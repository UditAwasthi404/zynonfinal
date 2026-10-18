"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { claimPlayback, releasePlayback } from "@/lib/music-playback";
import { mediaUrl } from "@/lib/media-url";

type Props = {
  postId: string;
  audioUrl: string;
  audioTitle?: string | null;
};

/**
 * Plays a post's attached song when the card is mostly on screen.
 * Music was saved on create but never played in the feed — this wires it up.
 * Starts muted (browser autoplay policy); tap the chip to hear sound.
 */
export function PostAttachedMusic({ postId, audioUrl, audioTitle }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [inView, setInView] = useState(false);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const src = mediaUrl(audioUrl);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.some(
          (e) => e.isIntersecting && e.intersectionRatio >= 0.45,
        );
        setInView(hit);
      },
      { threshold: [0, 0.45, 0.7] },
    );
    io.observe(root);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !src) return;

    if (el.dataset.postId !== postId || el.getAttribute("src") !== src) {
      el.src = src;
      el.dataset.postId = postId;
    }
    el.loop = true;
    el.muted = muted;

    if (inView && !document.hidden) {
      claimPlayback(el);
      void el
        .play()
        .then(() => {
          setPlaying(true);
          setBlocked(false);
        })
        .catch(() => {
          setPlaying(false);
          setBlocked(true);
        });
    } else {
      el.pause();
      setPlaying(false);
    }

    return () => {
      releasePlayback(el);
    };
  }, [inView, muted, src, postId]);

  useEffect(() => {
    function onVis() {
      const el = audioRef.current;
      if (!el) return;
      if (document.hidden) {
        el.pause();
        setPlaying(false);
      } else if (inView) {
        claimPlayback(el);
        void el
          .play()
          .then(() => setPlaying(true))
          .catch(() => {
            setPlaying(false);
            setBlocked(true);
          });
      }
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [inView]);

  if (!src) return null;

  async function onChipClick(e: MouseEvent) {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    // User gesture → allow unmuted playback
    const nextMuted = !muted ? true : false;
    if (muted) {
      setMuted(false);
      el.muted = false;
      claimPlayback(el);
      try {
        await el.play();
        setPlaying(true);
        setBlocked(false);
      } catch {
        setBlocked(true);
        setPlaying(false);
      }
      return;
    }
    setMuted(nextMuted);
  }

  return (
    <div
      ref={rootRef}
      className="mt-2 flex items-center gap-2 rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-2.5 py-1.5"
    >
      <audio ref={audioRef} preload="metadata" playsInline className="hidden" />
      <button
        type="button"
        aria-label={muted ? "Play song with sound" : "Mute song"}
        onClick={(e) => void onChipClick(e)}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--z-text)] text-[11px] font-bold text-[var(--z-bg)]"
      >
        {muted || blocked ? "▶" : playing ? "♪" : "Ⅱ"}
      </button>
      <button
        type="button"
        onClick={(e) => void onChipClick(e)}
        className="min-w-0 flex-1 text-left"
      >
        <p className="truncate text-[12px] font-semibold">
          ♪ {audioTitle?.trim() || "Original audio"}
        </p>
        <p className="truncate text-[10px] text-[var(--z-muted)]">
          {blocked
            ? "Tap to play"
            : muted
              ? "Tap for sound"
              : playing
                ? "Playing"
                : "Paused"}
        </p>
      </button>
    </div>
  );
}
