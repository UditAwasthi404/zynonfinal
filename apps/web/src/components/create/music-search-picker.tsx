"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, api , friendlyError } from "@/lib/api";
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
  const [suggestions, setSuggestions] = useState<Section[] | null>(() => suggestionsCache?.value ?? null);
  const [recent, setRecent] = useState<MusicTrack[]>([]);

  useEffect(() => {
    if (value) return;
    setRecent(readRecent());
    let alive = true;
    void loadSuggestions().then((s) => alive && setSuggestions(s)).catch(() => alive && setSuggestions([]));
    return () => { alive = false; };
  }, [value]);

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
            friendlyError(err, "Music search isn't available right now. Try again soon."),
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
      rememberRecent(t);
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

  const q = query.trim();
  const searching = q.length >= 2;

  const row = (t: MusicTrack) => {
    const playing = playingKey === t.id;
    const importing = importingId === t.id;
    return (
      <li
        key={t.id}
        role="option"
        aria-selected={false}
        className="flex items-center gap-3 rounded-[var(--z-radius)] px-2 py-1.5 transition-colors hover:bg-[var(--z-hover)]"
      >
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => void onPreview(t)}
          disabled={!t.previewUrl}
          aria-label={playing ? `Pause preview of ${t.title}` : `Play 30s preview of ${t.title}`}
          className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-[var(--z-radius-sm)] bg-[var(--z-surface-soft)] disabled:opacity-40"
        >
          {t.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.thumbnailUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[var(--z-muted)]">
              <MusicIcon size={18} aria-hidden />
            </span>
          )}
          <span
            className={[
              "absolute inset-0 flex items-center justify-center text-[13px] font-bold text-white transition-opacity",
              playing ? "bg-[color-mix(in_srgb,var(--z-accent)_70%,transparent)] opacity-100" : "bg-black/35 opacity-90 group-hover:opacity-100",
            ].join(" ")}
          >
            {playing ? "❚❚" : "▶"}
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
            <span className="block truncate text-[14px] font-semibold text-[var(--z-text)]">{t.title}</span>
            <span className="block truncate text-[12px] text-[var(--z-muted)]">
              {t.artist}
              {t.durationSec ? ` · ${formatDuration(t.durationSec)}` : ""}
            </span>
          </span>
          {importing ? (
            <Spinner size="sm" />
          ) : (
            <span className="shrink-0 rounded-full bg-[var(--z-accent-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--z-accent-text)]">
              Use
            </span>
          )}
        </button>
      </li>
    );
  };

  const section = (title: string, tracks: MusicTrack[], key: string) =>
    tracks.length ? (
      <section key={key} className="space-y-1">
        <h4 className="px-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--z-tertiary)]">{title}</h4>
        <ul role="listbox" aria-label={title} className="space-y-0.5">
          {tracks.map(row)}
        </ul>
      </section>
    ) : null;

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-[var(--z-muted)]">Add music</span>
        <span className="relative block">
          <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--z-tertiary)]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              setQuery(next);
              setLoading(next.trim().length >= 2);
              setError(null);
              if (next.trim().length < 2) setItems([]);
            }}
            placeholder="Search songs or artists"
            aria-controls={listId}
            aria-expanded={searching && open}
            role="combobox"
            aria-autocomplete="list"
            className="h-11 w-full rounded-full border border-transparent bg-[var(--z-surface-soft)] pl-10 pr-10 text-[14px] text-[var(--z-text)] outline-none transition placeholder:text-[var(--z-tertiary)] focus:border-[var(--z-accent)] focus:bg-[var(--z-surface)] focus:ring-[3px] focus:ring-[var(--z-ring)]"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => { setQuery(""); setItems([]); setLoading(false); }}
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[var(--z-muted)] hover:bg-[var(--z-hover)]"
            >
              ×
            </button>
          ) : null}
        </span>
      </label>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {MOOD_CHIPS.map((c) => {
          const on = q.toLowerCase() === c.query;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => { setQuery(on ? "" : c.query); setLoading(!on); setError(null); if (on) setItems([]); }}
              aria-pressed={on}
              className={[
                "shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                on ? "bg-[var(--z-accent)] text-[var(--z-accent-fg)]" : "bg-[var(--z-surface-soft)] text-[var(--z-secondary)] hover:bg-[var(--z-surface-high)]",
              ].join(" ")}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {error ? (
        <InlineAlert tone="warning" onDismiss={() => setError(null)}>
          {error}
        </InlineAlert>
      ) : null}

      <div id={listId} className="max-h-[22rem] space-y-4 overflow-y-auto overscroll-contain pr-0.5">
        {searching ? (
          loading ? (
            <SkeletonRows count={5} />
          ) : items.length > 0 ? (
            section("Results", items, "results")
          ) : !error ? (
            <p className="px-2 py-6 text-center text-[13px] text-[var(--z-muted)]">No songs found for “{q}”. Try another title or artist.</p>
          ) : null
        ) : (
          <>
            {section("Recently used", recent, "recent")}
            {suggestions === null ? (
              <section className="space-y-1">
                <div className="mx-2 h-3 w-20 animate-pulse rounded-full bg-[var(--z-surface-high)]" />
                <SkeletonRows count={6} />
              </section>
            ) : suggestions.length === 0 && recent.length === 0 ? (
              <p className="px-2 py-6 text-center text-[13px] text-[var(--z-muted)]">
                Search for any song or artist to add a 30-second clip.
              </p>
            ) : (
              suggestions.map((sct) => section(sct.title, sct.tracks, sct.id))
            )}
          </>
        )}
      </div>
    </div>
  );
}

const MOOD_CHIPS = [
  { label: "Bollywood", query: "bollywood hits" },
  { label: "Punjabi", query: "punjabi hits" },
  { label: "Pop", query: "pop hits" },
  { label: "Lo-fi", query: "lofi chill" },
  { label: "Hip-hop", query: "hip hop hits" },
  { label: "Romantic", query: "romantic songs" },
] as const;

function SkeletonRows({ count }: { count: number }) {
  return (
    <ul aria-hidden className="space-y-0.5">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-2 py-1.5">
          <span className="h-12 w-12 shrink-0 animate-pulse rounded-[var(--z-radius-sm)] bg-[var(--z-surface-high)]" />
          <span className="min-w-0 flex-1 space-y-2">
            <span className="block h-3 animate-pulse rounded-full bg-[var(--z-surface-high)]" style={{ width: `${60 - (i % 3) * 12}%` }} />
            <span className="block h-2.5 animate-pulse rounded-full bg-[var(--z-surface-soft)]" style={{ width: `${38 - (i % 2) * 10}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

type Section = { id: string; title: string; tracks: MusicTrack[] };
const RECENT_KEY = "zynon.music.recent";
let suggestionsCache: { at: number; value: Section[] } | null = null;

function readRecent(): MusicTrack[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(raw) ? (raw as MusicTrack[]).filter((t) => t && t.id && t.title).slice(0, 6) : [];
  } catch {
    return [];
  }
}

function rememberRecent(t: MusicTrack) {
  try {
    // Store the provider track (not the imported URL) so it can be re-imported.
    const slim: MusicTrack = { ...t, audioUrl: null };
    const next = [slim, ...readRecent().filter((r) => r.id !== t.id)].slice(0, 6);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage full / disabled */
  }
}

/** Backend suggestions, or curated searches if that endpoint isn't deployed. */
async function loadSuggestions(): Promise<Section[]> {
  if (suggestionsCache && Date.now() - suggestionsCache.at < 10 * 60_000) return suggestionsCache.value;
  let sections: Section[] = [];
  try {
    const res = await api.musicSuggestions(12);
    sections = res.map((s) => ({ id: s.id, title: s.title, tracks: s.tracks.map(toTrack) }));
  } catch {
    // Endpoint not deployed / failing: build sections from popular artists.
    const pick = async (title: string, id: string, artists: string[]) => {
      const res = await Promise.allSettled(artists.map((a) => api.searchMusic(a, 3)));
      const tracks = res.flatMap((r) => (r.status === "fulfilled" ? r.value.map(toTrack) : []));
      if (tracks.length) sections.push({ id, title, tracks });
    };
    await Promise.all([
      pick("Trending", "trending", ["The Weeknd", "Sabrina Carpenter", "Billie Eilish", "Taylor Swift"]),
      pick("Popular in India", "india", ["Arijit Singh", "Diljit Dosanjh", "AP Dhillon", "Shreya Ghoshal"]),
    ]);
    sections.sort((a, b) => (a.id === "trending" ? -1 : b.id === "trending" ? 1 : 0));
  }
  sections = sections.filter((s) => s.tracks.length > 0);
  if (sections.length) suggestionsCache = { at: Date.now(), value: sections };
  return sections;
}

export function trackLabel(track: MusicTrack) {
  return `${track.title} · ${track.artist}`;
}
