"use client";

import { useEffect } from "react";
import { MusicIcon } from "@/components/ui/icons";
import { useAutoMusic } from "@/hooks/use-auto-music";
import { setAutoMusicSound } from "@/lib/music-playback";

/** Play / mute control for a note's attached audio preview. */
export function NoteMusicPlayer({
  noteId,
  audioUrl,
  audioTitle,
  active,
}: {
  noteId: string;
  audioUrl: string;
  audioTitle?: string | null;
  active: boolean;
}) {
  const music = useAutoMusic(noteId, audioUrl, active);

  useEffect(() => {
    if (active && music.hasMusic) setAutoMusicSound(true);
  }, [active, music.hasMusic]);

  if (!music.hasMusic) return null;

  return (
    <button
      type="button"
      onClick={() => music.toggleSound()}
      className="mt-4 flex w-full items-center gap-3 rounded-xl border border-[var(--z-border)] bg-[var(--z-accent-soft)] px-3 py-2.5 text-left transition hover:bg-[var(--z-hover)]"
      aria-label={
        music.soundOn && music.playing ? "Mute note music" : "Play note music"
      }
    >
      <span
        className={[
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--z-accent-ink)]",
          music.playing ? "bg-[var(--z-accent)]" : "bg-[var(--z-secondary)]",
        ].join(" ")}
      >
        <MusicIcon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">
          {audioTitle || "Music"}
        </span>
        <span className="block text-[11px] text-[var(--z-muted)]">
          {music.blocked
            ? "Tap to play"
            : music.playing && music.soundOn
              ? "Playing · tap to mute"
              : "Tap to play"}
        </span>
      </span>
      <span
        className={[
          "h-2 w-2 shrink-0 rounded-full",
          music.playing && music.soundOn
            ? "bg-[var(--z-success)]"
            : "bg-[var(--z-muted)]",
        ].join(" ")}
        aria-hidden
      />
    </button>
  );
}
