"use client";

import type { CSSProperties, ReactNode } from "react";
import type { StorySticker, StoryTextStyle } from "@/lib/types";

/**
 * Pure, size-independent renderer for a single story sticker.
 *
 * Every dimension is in `cqw` (percent of the story canvas width) so the
 * editor preview and the story viewer render a sticker pixel-identically
 * regardless of screen size. The parent must set `container-type:
 * inline-size` on the 9:16 canvas (see `StoryCanvasFrame`).
 */

export const STORY_FONTS: Record<
  NonNullable<StoryTextStyle["font"]>,
  { label: string; family: string; weight: number; tracking?: string; transform?: CSSProperties["textTransform"] }
> = {
  classic: { label: "Classic", family: "var(--font-body), system-ui, sans-serif", weight: 700 },
  modern: { label: "Modern", family: "var(--font-body), system-ui, sans-serif", weight: 500, tracking: "-0.02em" },
  serif: { label: "Serif", family: "var(--font-story-serif), ui-serif, Georgia, serif", weight: 700, tracking: "-0.01em" },
  typewriter: { label: "Typewriter", family: "var(--font-mono), ui-monospace, Menlo, monospace", weight: 500 },
  strong: { label: "Strong", family: "var(--font-body), system-ui, sans-serif", weight: 900, tracking: "-0.03em", transform: "uppercase" },
  neon: { label: "Neon", family: "var(--font-story-script), 'Brush Script MT', 'Segoe Script', cursive", weight: 400 },
};

export const STORY_COLORS = [
  "#ffffff",
  "#0b0b0e",
  "#ff3b5c",
  "#ff8a3d",
  "#ffd23f",
  "#3ddc97",
  "#3db8ff",
  "#7c5cff",
  "#ff6ad5",
];

function readableOn(color: string) {
  const hex = color.replace("#", "");
  if (hex.length !== 6) return "#0b0b0e";
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? "#0b0b0e" : "#ffffff";
}

const chipBase: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "1.6cqw",
  borderRadius: "999px",
  padding: "1.8cqw 3.6cqw",
  fontWeight: 700,
  fontSize: "4.2cqw",
  lineHeight: 1.1,
  whiteSpace: "nowrap",
  boxShadow: "0 1.2cqw 4cqw rgba(0,0,0,0.22)",
};

const cardBase: CSSProperties = {
  borderRadius: "5cqw",
  background: "rgba(255,255,255,0.96)",
  color: "#0b0b0e",
  boxShadow: "0 2cqw 6cqw rgba(0,0,0,0.25)",
  padding: "4cqw",
  width: "62cqw",
};

function Glyph({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden style={{ fontSize: "1.05em", lineHeight: 1 }}>
      {children}
    </span>
  );
}

export function StickerVisual({
  sticker,
  interactive = false,
}: {
  sticker: StorySticker;
  /** When true (viewer), links/mentions become clickable. */
  interactive?: boolean;
}) {
  switch (sticker.type) {
    case "text": {
      const font = STORY_FONTS[sticker.font ?? "classic"] ?? STORY_FONTS.classic;
      const color = sticker.color ?? "#ffffff";
      const bg = sticker.bg ?? "none";
      const style: CSSProperties = {
        fontFamily: font.family,
        fontWeight: font.weight,
        letterSpacing: font.tracking,
        textTransform: font.transform,
        fontSize: "7.4cqw",
        lineHeight: 1.18,
        textAlign: sticker.align ?? "center",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        maxWidth: "84cqw",
        display: "inline-block",
        padding: bg === "none" ? "0.5cqw 1cqw" : "1.6cqw 3.4cqw",
        borderRadius: "3.4cqw",
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
      };
      if (bg === "solid") {
        style.background = color;
        style.color = readableOn(color);
      } else if (bg === "soft") {
        style.background = "rgba(0,0,0,0.42)";
        style.color = color;
        style.backdropFilter = "blur(6px)";
      } else {
        style.color = color;
        style.textShadow =
          sticker.font === "neon"
            ? `0 0 2cqw ${color}, 0 0 5cqw ${color}`
            : "0 0.4cqw 2cqw rgba(0,0,0,0.45)";
      }
      return <span style={style}>{sticker.text}</span>;
    }
    case "mention": {
      const inner = (
        <span style={{ ...chipBase, background: "rgba(255,255,255,0.95)", color: "#0b0b0e" }}>
          <span style={{ color: "#5b5bd6" }}>@</span>
          {sticker.username}
        </span>
      );
      return interactive ? (
        <a href={`/${sticker.username}`} style={{ pointerEvents: "auto" }} aria-label={`Open @${sticker.username}`}>
          {inner}
        </a>
      ) : (
        inner
      );
    }
    case "hashtag":
      return (
        <span style={{ ...chipBase, background: "rgba(255,255,255,0.95)", color: "#5b5bd6" }}>
          #{sticker.tag}
        </span>
      );
    case "location":
      return (
        <span style={{ ...chipBase, background: "rgba(255,255,255,0.95)", color: "#5b5bd6" }}>
          <Glyph>📍</Glyph>
          {sticker.name}
        </span>
      );
    case "time":
      return (
        <span
          style={{
            ...chipBase,
            background: "rgba(0,0,0,0.5)",
            color: "#fff",
            fontSize: "9cqw",
            padding: "2cqw 5cqw",
            fontVariantNumeric: "tabular-nums",
            letterSpacing: "-0.02em",
            backdropFilter: "blur(6px)",
          }}
        >
          {sticker.label}
        </span>
      );
    case "link": {
      let host = sticker.label || sticker.url;
      try {
        host = sticker.label || new URL(sticker.url).hostname.replace(/^www\./, "");
      } catch {
        /* keep raw */
      }
      const inner = (
        <span style={{ ...chipBase, background: "rgba(255,255,255,0.95)", color: "#1d6bff" }}>
          <Glyph>🔗</Glyph>
          {host}
        </span>
      );
      return interactive ? (
        <a
          href={sticker.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          style={{ pointerEvents: "auto" }}
        >
          {inner}
        </a>
      ) : (
        inner
      );
    }
    case "emoji":
      return (
        <span style={{ fontSize: "18cqw", lineHeight: 1, filter: "drop-shadow(0 1cqw 2cqw rgba(0,0,0,0.25))" }}>
          {sticker.emoji}
        </span>
      );
    case "gif":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={sticker.url}
          alt=""
          draggable={false}
          style={{ width: "36cqw", height: "auto", display: "block", borderRadius: "2cqw" }}
        />
      );
    case "music": {
      const variant = sticker.variant ?? "card";
      if (variant === "chip") {
        return (
          <span style={{ ...chipBase, background: "rgba(0,0,0,0.5)", color: "#fff", backdropFilter: "blur(6px)" }}>
            <Glyph>♪</Glyph>
            <span style={{ maxWidth: "52cqw", overflow: "hidden", textOverflow: "ellipsis" }}>
              {sticker.title}
            </span>
          </span>
        );
      }
      if (variant === "lyrics") {
        return (
          <span
            style={{
              display: "inline-block",
              maxWidth: "76cqw",
              textAlign: "center",
              color: "#fff",
              fontWeight: 800,
              fontSize: "6.6cqw",
              lineHeight: 1.2,
              textShadow: "0 0.5cqw 2.4cqw rgba(0,0,0,0.5)",
            }}
          >
            <span style={{ opacity: 0.75, fontSize: "3.6cqw", display: "block", marginBottom: "1cqw" }}>
              ♪ {sticker.artist ?? "Now playing"}
            </span>
            {sticker.title}
          </span>
        );
      }
      return (
        <span
          style={{
            ...cardBase,
            width: "60cqw",
            display: "flex",
            alignItems: "center",
            gap: "3cqw",
            padding: "2.6cqw",
          }}
        >
          {sticker.artworkUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={sticker.artworkUrl}
              alt=""
              draggable={false}
              style={{ width: "13cqw", height: "13cqw", borderRadius: "2.6cqw", objectFit: "cover", flexShrink: 0 }}
            />
          ) : (
            <span
              style={{
                width: "13cqw",
                height: "13cqw",
                borderRadius: "2.6cqw",
                background: "linear-gradient(135deg,#8e8cf5,#5b5bd6)",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "6cqw",
                flexShrink: 0,
              }}
            >
              ♪
            </span>
          )}
          <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: "0.6cqw" }}>
            <span
              style={{
                fontWeight: 800,
                fontSize: "3.9cqw",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {sticker.title.split(" — ")[0]}
            </span>
            <span
              style={{
                fontSize: "3.2cqw",
                opacity: 0.6,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {sticker.artist ?? sticker.title.split(" — ")[1] ?? "Original audio"}
            </span>
            <span aria-hidden style={{ display: "flex", gap: "0.8cqw", alignItems: "flex-end", height: "2.6cqw" }}>
              {[0.5, 1, 0.7, 0.9, 0.4, 0.8, 0.6].map((h, i) => (
                <span
                  key={i}
                  className="z-eq-bar"
                  style={{
                    width: "0.8cqw",
                    height: `${h * 100}%`,
                    borderRadius: "1cqw",
                    background: "linear-gradient(180deg,#8e4ec6,#5b5bd6)",
                    animationDelay: `${i * 90}ms`,
                  }}
                />
              ))}
            </span>
          </span>
        </span>
      );
    }
    case "question":
      return (
        <span style={{ ...cardBase, display: "block", textAlign: "center", padding: 0, overflow: "hidden" }}>
          <span
            style={{
              display: "block",
              background: "linear-gradient(135deg,#8e8cf5,#5b5bd6)",
              color: "#fff",
              padding: "3.6cqw 4cqw",
              fontWeight: 800,
              fontSize: "4.6cqw",
              lineHeight: 1.2,
            }}
          >
            {sticker.prompt}
          </span>
          <span
            style={{
              display: "block",
              margin: "3cqw",
              padding: "2.6cqw",
              borderRadius: "3cqw",
              background: "rgba(11,11,14,0.06)",
              color: "rgba(11,11,14,0.45)",
              fontSize: "3.6cqw",
              fontWeight: 600,
            }}
          >
            Type something…
          </span>
        </span>
      );
    case "poll":
      // Editor preview only — the viewer swaps in the interactive StoryPoll.
      return (
        <span style={{ ...cardBase, display: "block", textAlign: "center" }}>
          <span style={{ display: "block", fontWeight: 800, fontSize: "4.6cqw", marginBottom: "3cqw" }}>
            {sticker.question}
          </span>
          <span style={{ display: "flex", gap: "2cqw" }}>
            {sticker.options.map((o, i) => (
              <span
                key={i}
                style={{
                  flex: 1,
                  padding: "2.6cqw",
                  borderRadius: "3cqw",
                  background: "rgba(11,11,14,0.06)",
                  fontWeight: 700,
                  fontSize: "3.9cqw",
                  color: i === 0 ? "#3db8ff" : "#e5484d",
                }}
              >
                {o}
              </span>
            ))}
          </span>
        </span>
      );
    case "add_yours":
      return (
        <span style={{ ...cardBase, display: "block", textAlign: "center", width: "56cqw" }}>
          <span style={{ display: "block", fontSize: "3cqw", fontWeight: 700, opacity: 0.5, letterSpacing: "0.08em" }}>
            ADD YOURS
          </span>
          <span style={{ display: "block", fontWeight: 800, fontSize: "4.6cqw", marginTop: "1cqw" }}>
            {sticker.prompt}
          </span>
        </span>
      );
    case "drawing":
      return null; // rendered by DrawingLayer as a full-canvas SVG
    default:
      return null;
  }
}

/** Full-canvas SVG for freehand pen strokes (normalized coordinates). */
export function DrawingLayer({
  strokes,
  className,
}: {
  strokes: { color: string; width: number; points: number[] }[];
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 1000 1778"
      preserveAspectRatio="none"
      aria-hidden
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
    >
      {strokes.map((s, i) => {
        const pts: string[] = [];
        for (let k = 0; k + 1 < s.points.length; k += 2) {
          pts.push(`${(s.points[k] * 1000).toFixed(1)},${(s.points[k + 1] * 1778).toFixed(1)}`);
        }
        return (
          <polyline
            key={i}
            points={pts.join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width * 1000}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}

export function placementStyle(s: StorySticker): CSSProperties {
  return {
    position: "absolute",
    left: `${(s.x ?? 0.5) * 100}%`,
    top: `${(s.y ?? 0.5) * 100}%`,
    transform: `translate(-50%, -50%) rotate(${s.rotation ?? 0}deg) scale(${s.scale ?? 1})`,
    transformOrigin: "center",
  };
}

export function isPositioned(s: StorySticker) {
  return typeof s.x === "number" && typeof s.y === "number";
}
