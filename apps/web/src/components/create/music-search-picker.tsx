"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, api } from "@/lib/api";
import type { MusicSearchItem } from "@/lib/types";
import {
  playingPreviewKey,
  stopPreview,
  subscribePreview,
  togglePreview,
} from "@/lib/music-playback";
import { MusicPreviewPlayer } from "@/components/music/music-preview-player";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Spinner } from "@/components/ui/spinner";
import { MusicIcon } from "@/components/ui/icons";

export type MusicTrack = {
  /** Namespaced id (`deezer:123` / `itunes:456`) */
  id: string;
  /** Legacy alias of id (stored in profileMusicVideoId) */
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string | null;
  /** Provider track page (Deezer / Apple Music) */
  url: string;
  /**
   * Playable audio. After selection this is the durable imported URL
   * (Cloudinary), so callers can store it as `audioUrl`.
   */
  previewUrl: string | null;
  source?: MusicSearchItem["source"];
  album?: string | null;
  durationSec?: number | null;
  /** Set once the preview is imported into Zynon storage. */
  audioUrl?: string | null;
};

type Props = {
  value: MusicTrack | null;
  onChange: (track: MusicTrack | null) => void;
  compact?: boolean;
  playable?: boolean;
};

function toTrack(r: MusicSearchItem): MusicTrack {
  return {
    id: r.id,
    videoId: r.videoId || r.id,
    title: r.title,
    artist: r.artist,
    thumbnailUrl: r.artworkUrl ?? r.thumbnailUrl ?? null,
    url: r.url ?? "",
    previewUrl: r.previewUrl ?? null,
    source: r.source,
    album: r.album,
    durationSec: r.durationSec,
  };
}

function usePlayingPreview() {
  return useSyncExternalStore(subscribePreview, playingPreviewKey, () => null);
}

function formatDuration(sec?: number | null) {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/** Provider page for a stored namespaced id (profile music etc.). */
export function musicSourceUrl(id: string | null | undefined): string | null {
  if (!id) return null;
  const m = /^(deezer|itunes):(\d+)$/.exec(id);
  if (!m) return null;
  return m[1] === "deezer"
    ? `https://www.deezer.com/track/${m[2]}`
    : `https://music.apple.com/song/${m[2]}`;
}

/**
 * Music search (Deezer → iTunes fallback) · debounced + generation-guarded.
 * Rows preview on one shared audio element; picking a row imports the 30s
 * preview into Zynon storage so the saved audioUrl never expires.
 */
export function MusicSearchPicker({
  value,
  onChange,
  compact,
  playable = true,
}: Props) {
  const listId = useId();
  const genRef = useRef(0);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const playingKey = usePlayingPreview();

  useEffect(() => {
    const q = query.trim();
    const gen = ++genRef.current;
    if (q.length < 2) return;
    const t = window.setTimeout(() => {
      void api
        .searchMusic(q)
        .then((rows) => {
          if (gen !== genRef.current) return;
          setItems(rows.map(toTrack));
          setOpen(true);
        })
        .catch((err) => {
          if (gen !== genRef.current) return;
          setItems([]);
          setError(
            err instanceof Error ? err.message : "Music search unavailable",
          );
        })
        .finally(() => {
          if (gen === genRef.current) setLoading(false);
        });
    }, 320);
    return () => window.clearTimeout(t);
  }, [query]);

  // Stop row previews when the picker unmounts.
  useEffect(() => () => stopPreview(), []);

  async function onPreview(t: MusicTrack) {
    if (!t.previewUrl) return;
    try {
      await togglePreview(t.id, t.previewUrl);
    } catch {
      setError("Couldn't play this preview.");
    }
  }

  async function onPick(t: MusicTrack) {
    if (importingId) return;
    if (!t.source) {
      onChange(t);
      return;
    }
    stopPreview();
    setImportingId(t.id);
    setError(null);
    try {
      const res = await api.importMusic(t.source, t.id);
      onChange({ ...t, previewUrl: res.audioUrl, audioUrl: res.audioUrl });
      setQuery("");
      setItems([]);
      setOpen(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't add this song. Try another.",
      );
    } finally {
      setImportingId(null);
    }
  }

  if (value) {
    return (
      <div className="space-y-2">
        <div
          className={[
            "flex items-center gap-3 border border-[var(--z-border)] bg-[var(--z-bg)] p-2.5",
            compact ? "rounded-lg" : "rounded-xl",
          ].join(" ")}
        >
          {value.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value.thumbnailUrl}
              alt=""
              className="h-11 w-11 shrink-0 object-cover"
            />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-[var(--z-surface-soft)] text-[var(--z-muted)]">
              <MusicIcon size={18} aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{value.title}</p>
            <p className="truncate text-[11px] text-[var(--z-muted)]">
              {value.artist}
              {!value.previewUrl ? " · no preview" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="shrink-0 px-2 text-[12px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
          >
            Clear
          </button>
        </div>
        {playable ? (
          <MusicPreviewPlayer
            track={{
              title: value.title,
              artist: value.artist,
              videoId: value.videoId,
              url: value.url || musicSourceUrl(value.id),
              previewUrl: value.previewUrl,
            }}
            compact
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative space-y-2">
      <label className="block">
        <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          Search music
        </span>
        <input
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setLoading(next.trim().length >= 2);
            setError(null);
            if (next.trim().length < 2) setItems([]);
          }}
          onFocus={() => items.length > 0 && setOpen(true)}
          placeholder="Song or artist…"
          aria-controls={listId}
          aria-expanded={open}
          role="combobox"
          aria-autocomplete="list"
          className="h-11 w-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3.5 text-[14px] outline-none focus:border-[var(--z-text)] focus:ring-[3px] focus:ring-[var(--z-ring)]"
        />
      </label>
      {loading ? (
        <p className="text-[11px] text-[var(--z-muted)]">Searching…</p>
      ) : null}
      {!loading && open && query.trim().length >= 2 && items.length === 0 && !error ? (
        <p className="text-[11px] text-[var(--z-muted)]">No songs found.</p>
      ) : null}
      {error ? (
        <InlineAlert tone="warning" onDismiss={() => setError(null)}>
          {error}
        </InlineAlert>
      ) : null}
      {open && items.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 z-30 max-h-72 overflow-auto border border-[var(--z-border)] bg-[var(--z-surface)] py-1 shadow-[var(--z-shadow)]"
        >
          {items.map((t) => {
            const playing = playingKey === t.id;
            const importing = importingId === t.id;
            return (
              <li
                key={t.id}
                role="option"
                aria-selected={false}
                className="flex items-center gap-2 px-2.5 py-1.5 hover:bg-[var(--z-hover)]"
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void onPreview(t)}
                  disabled={!t.previewUrl}
                  aria-label={playing ? `Pause ${t.title}` : `Play ${t.title}`}
                  className="relative h-10 w-10 shrink-0 overflow-hidden bg-[var(--z-surface-soft)] disabled:opacity-40"
                >
                  {t.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={t.thumbnailUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-[12px] font-bold text-white">
                    {playing ? "Ⅱ" : "▶"}
                  </span>
                </button>
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-60"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void onPick(t)}
                  disabled={Boolean(importingId)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">
                      {t.title}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--z-muted)]">
                      {t.artist}
                      {t.durationSec ? ` · ${formatDuration(t.durationSec)}` : ""}
                    </span>
                  </span>
                  {importing ? (
                    <Spinner size="sm" />
                  ) : (
                    <span className="shrink-0 text-[11px] font-semibold text-[var(--z-muted)]">
                      Use
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function trackLabel(track: MusicTrack) {
  return `${track.title} · ${track.artist}`;
}
