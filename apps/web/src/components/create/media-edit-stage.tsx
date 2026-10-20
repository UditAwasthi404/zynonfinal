"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { api } from "@/lib/api";

export type MediaTag = {
  id: string;
  username: string;
  /** Percent of image width / height (0–100) */
  x: number;
  y: number;
};

export type Aspect = "original" | "1:1" | "4:5" | "16:9";

export const ASPECTS: { id: Aspect; label: string; ratio?: number }[] = [
  { id: "original", label: "Original" },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

type Props = {
  previewUrl: string;
  isVideo?: boolean;
  aspect: Aspect;
  onAspectChange: (a: Aspect) => void;
  tags: MediaTag[];
  onTagsChange: (tags: MediaTag[]) => void;
};

/**
 * Crop aspect presets + click-to-tag with anchored people search.
 */
export function MediaEditStage({
  previewUrl,
  isVideo,
  aspect,
  onAspectChange,
  tags,
  onTagsChange,
}: Props) {
  const listId = useId();
  const frameRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<
    { username: string; fullName: string | null }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const genRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const ratio = ASPECTS.find((a) => a.id === aspect)?.ratio;

  useEffect(() => {
    if (!pending) return;
    inputRef.current?.focus();
  }, [pending]);

  useEffect(() => {
    if (!pending || query.trim().length < 1) {
      setHits([]);
      return;
    }
    const gen = ++genRef.current;
    setLoading(true);
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(query.trim())
        .then((rows) => {
          if (gen !== genRef.current) return;
          setHits(
            rows.slice(0, 6).map((r) => ({
              username: r.username,
              fullName: r.fullName,
            })),
          );
        })
        .catch(() => {
          if (gen === genRef.current) setHits([]);
        })
        .finally(() => {
          if (gen === genRef.current) setLoading(false);
        });
    }, 280);
    return () => window.clearTimeout(t);
  }, [pending, query]);

  function onFrameClick(e: MouseEvent<HTMLDivElement>) {
    if (isVideo) return;
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setPending({
      x: Math.min(96, Math.max(4, x)),
      y: Math.min(96, Math.max(4, y)),
    });
    setQuery("");
    setHits([]);
  }

  function addTag(username: string) {
    if (!pending) return;
    const next: MediaTag = {
      id: `${username}-${pending.x.toFixed(1)}-${pending.y.toFixed(1)}`,
      username,
      x: pending.x,
      y: pending.y,
    };
    onTagsChange([
      ...tags.filter((t) => t.username !== username),
      next,
    ].slice(0, 20));
    setPending(null);
    setQuery("");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {ASPECTS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onAspectChange(a.id)}
            className={[
              "rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
              aspect === a.id
                ? "text-[var(--z-bg)]"
                : "border border-[var(--z-border)] text-[var(--z-muted)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
            style={
              aspect === a.id
                ? { background: "var(--z-create-grad)" }
                : undefined
            }
          >
            {a.label}
          </button>
        ))}
      </div>

      <div
        ref={frameRef}
        role="presentation"
        onClick={onFrameClick}
        className={[
          "relative mx-auto w-full max-w-lg overflow-hidden rounded-xl bg-[#0d0d0d]",
          isVideo ? "cursor-default" : "cursor-crosshair",
        ].join(" ")}
        style={
          ratio
            ? { aspectRatio: String(ratio), maxHeight: "52dvh" }
            : { maxHeight: "52dvh" }
        }
      >
        {isVideo ? (
          <video
            src={previewUrl}
            className="h-full w-full object-contain"
            controls
            playsInline
            muted
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt="Edit preview"
            className="h-full w-full object-cover"
            draggable={false}
          />
        )}

        {tags.map((t) => (
          <button
            key={t.id}
            type="button"
            className="absolute z-[1] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white shadow-md"
            style={{ left: `${t.x}%`, top: `${t.y}%` }}
            onClick={(e) => {
              e.stopPropagation();
              onTagsChange(tags.filter((x) => x.id !== t.id));
            }}
            title="Remove tag"
          >
            @{t.username} ×
          </button>
        ))}

        {pending ? (
          <div
            className="absolute z-[2] w-[220px] -translate-x-1/2 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] p-2 shadow-[var(--z-shadow)]"
            style={{
              left: `${pending.x}%`,
              top: `${pending.y}%`,
              marginTop: 12,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-l border-t border-[var(--z-border)] bg-[var(--z-surface)]"
              aria-hidden
            />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search to tag…"
              aria-controls={listId}
              aria-autocomplete="list"
              className="h-9 w-full rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-2.5 text-[13px] outline-none focus:border-[var(--z-accent)]"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setPending(null);
                }
              }}
            />
            <ul
              id={listId}
              role="listbox"
              className="mt-1 max-h-40 overflow-auto"
            >
              {loading && hits.length === 0 ? (
                <li className="px-2 py-1.5 text-[12px] text-[var(--z-muted)]">
                  Searching…
                </li>
              ) : null}
              {!loading && query.trim() && hits.length === 0 ? (
                <li className="px-2 py-1.5 text-[12px] text-[var(--z-muted)]">
                  No matches
                </li>
              ) : null}
              {hits.map((h) => (
                <li key={h.username} role="option">
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-[var(--z-hover)]"
                    onClick={() => addTag(h.username)}
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-[var(--z-bg)]"
                      style={{ background: "var(--z-create-grad)" }}
                      aria-hidden
                    >
                      {h.username.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        @{h.username}
                      </span>
                      {h.fullName ? (
                        <span className="block truncate text-[11px] text-[var(--z-muted)]">
                          {h.fullName}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-1 w-full py-1 text-[11px] font-semibold text-[var(--z-muted)]"
              onClick={() => setPending(null)}
            >
              Cancel tag
            </button>
          </div>
        ) : null}
      </div>

      {!isVideo ? (
        <p className="text-center text-[11px] text-[var(--z-muted)]">
          Tap the photo to tag people · choose an aspect ratio above
        </p>
      ) : null}
    </div>
  );
}

export type { Aspect as MediaAspect };
