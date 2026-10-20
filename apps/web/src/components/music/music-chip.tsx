"use client";

import type { MouseEvent } from "react";
import { MusicIcon } from "@/components/ui/icons";

type Props = {
  title: string;
  playing: boolean;
  soundOn: boolean;
  blocked: boolean;
  onToggleSound: () => void;
  className?: string;
};

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" aria-hidden>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
      {muted ? (
        <path
          d="M16 9l5 5m0-5l-5 5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/**
 * Instagram-style music chip overlaid on media: "♪ Title · Artist" marquee +
 * a round mute toggle. Shows "Tap for sound" while muted / autoplay-blocked.
 */
export function MusicChip({
  title,
  playing,
  soundOn,
  blocked,
  onToggleSound,
  className = "",
}: Props) {
  const muted = !soundOn || blocked;
  function onClick(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    onToggleSound();
  }
  return (
    <div
      className={[
        "pointer-events-none relative z-[12] flex items-end justify-between gap-2",
        className,
      ].join(" ")}
    >
      <button
        type="button"
        onClick={onClick}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="pointer-events-auto flex min-w-0 max-w-[75%] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm"
        aria-label={muted ? `Play ${title}` : `Song: ${title}`}
      >
        <span aria-hidden className={playing && !muted ? "z-music-bounce" : ""}>
          <MusicIcon size={12} />
        </span>
        <span className="truncate">{title}</span>
        {muted ? (
          <span className="shrink-0 font-normal text-white/75">
            · Tap for sound
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={onClick}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        aria-label={muted ? "Unmute" : "Mute"}
        aria-pressed={!muted}
        className="pointer-events-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
      >
        <SpeakerIcon muted={muted} />
      </button>
    </div>
  );
}
