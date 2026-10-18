"use client";

import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/api";
import { SpotifyAudioPlayer } from "@/components/music/spotify-audio-player";
import { InlineAlert } from "@/components/ui/inline-alert";

export type MusicTrack = {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string | null;
  url: string;
  previewUrl: string | null;
};

type Props = {
  value: MusicTrack | null;
  onChange: (track: MusicTrack | null) => void;
  compact?: boolean;
  playable?: boolean;
};

/** Spotify search via backend · debounced + generation-guarded. */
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
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setItems([]);
      setLoading(false);
      return;
    }
    const gen = ++genRef.current;
    setLoading(true);
    setError(null);
    const t = window.setTimeout(() => {
      void api
        .searchMusic(q)
        .then((rows) => {
          if (gen !== genRef.current) return;
          setItems(
            rows.map((r) => ({
              id: r.id,
              videoId: r.videoId || r.id,
              title: r.title,
              artist: r.artist,
              thumbnailUrl: r.thumbnailUrl,
              url: r.url,
              previewUrl: r.previewUrl ?? null,
            })),
          );
          setOpen(true);
        })
        .catch((err) => {
          if (gen !== genRef.current) return;
          setItems([]);
          setError(
            err instanceof Error
              ? err.message
              : "Spotify search unavailable",
          );
        })
        .finally(() => {
          if (gen === genRef.current) setLoading(false);
        });
    }, 320);
    return () => window.clearTimeout(t);
  }, [query]);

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
            <span className="flex h-11 w-11 shrink-0 items-center justify-center bg-[var(--z-surface-soft)] text-[14px]">
              ♪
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
          <SpotifyAudioPlayer
            track={{
              title: value.title,
              artist: value.artist,
              videoId: value.videoId,
              url: value.url,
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
          Search Spotify
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => items.length > 0 && setOpen(true)}
          placeholder="Song, artist, or album…"
          aria-controls={listId}
          aria-expanded={open}
          role="combobox"
          aria-autocomplete="list"
          className="h-11 w-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3.5 text-[14px] outline-none focus:border-[var(--z-text)] focus:ring-[3px] focus:ring-[var(--z-ring)]"
        />
      </label>
      {loading ? (
        <p className="text-[11px] text-[var(--z-muted)]">Searching Spotify…</p>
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
          className="absolute left-0 right-0 z-30 max-h-56 overflow-auto border border-[var(--z-border)] bg-[var(--z-surface)] py-1 shadow-[var(--z-shadow)]"
        >
          {items.map((t) => (
            <li key={t.id} role="option">
              <button
                type="button"
                className="flex w-full items-center gap-3 px-2.5 py-2 text-left hover:bg-[var(--z-hover)]"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(t);
                  setQuery("");
                  setItems([]);
                  setOpen(false);
                }}
              >
                {t.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={t.thumbnailUrl}
                    alt=""
                    className="h-10 w-10 shrink-0 object-cover"
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--z-surface-soft)] text-[12px]">
                    ♪
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold">
                    {t.title}
                  </span>
                  <span className="block truncate text-[11px] text-[var(--z-muted)]">
                    {t.artist}
                    {t.previewUrl ? "" : " · preview unavailable"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function trackLabel(track: MusicTrack) {
  return `${track.title} · ${track.artist}`;
}
