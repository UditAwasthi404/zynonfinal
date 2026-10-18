"use client";

import { useEffect, useRef, useState } from "react";
import { MusicVisualizer } from "./music-visualizer";
import { InlineAlert } from "@/components/ui/inline-alert";

export type SpotifyPlayTrack = {
  title: string;
  artist?: string | null;
  /** Spotify track id (stored in profileMusicVideoId) */
  videoId: string;
  url?: string | null;
  /** Official Spotify ~30s preview MP3 */
  previewUrl?: string | null;
};

type Props = {
  track: SpotifyPlayTrack;
  autoResolve?: boolean;
  compact?: boolean;
  className?: string;
};

/**
 * Plays Spotify preview_url from the Web API (backend search).
 * Full tracks require Spotify Premium + Web Playback SDK — previews are what
 * the public API allows for download/play without user OAuth.
 */
export function SpotifyAudioPlayer({
  track,
  compact,
  className = "",
}: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [playing, setPlaying] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const preview = track.previewUrl?.trim() || null;

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    setError(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
  }, [track.videoId, preview]);

  useEffect(() => {
    return () => {
      void ctxRef.current?.close().catch(() => undefined);
      ctxRef.current = null;
      sourceRef.current = null;
      analyserRef.current = null;
    };
  }, []);

  function wireAnalyser(audio: HTMLAudioElement) {
    if (sourceRef.current) {
      setAnalyser(analyserRef.current);
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(audio);
    const node = ctx.createAnalyser();
    node.fftSize = 256;
    source.connect(node);
    node.connect(ctx.destination);
    ctxRef.current = ctx;
    sourceRef.current = source;
    analyserRef.current = node;
    setAnalyser(node);
  }

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!preview) {
      setError(
        "Spotify has no preview for this track. Open it in Spotify instead.",
      );
      return;
    }
    try {
      if (!audio.src) {
        audio.crossOrigin = "anonymous";
        audio.src = preview;
      }
      wireAnalyser(audio);
      if (ctxRef.current?.state === "suspended") {
        await ctxRef.current.resume();
      }
      if (audio.paused) {
        await audio.play();
        setPlaying(true);
      } else {
        audio.pause();
        setPlaying(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Playback failed");
      setPlaying(false);
    }
  }

  async function onDownload() {
    if (!preview) {
      setError("No Spotify preview available to save.");
      return;
    }
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch(preview, { mode: "cors" });
      if (!res.ok) throw new Error("Could not fetch preview");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `${`${track.title}-${track.artist ?? "spotify"}`
        .replace(/[^\w.-]+/g, "_")
        .slice(0, 60)}.mp3`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Download failed — open the track in Spotify instead",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className={[
        "border border-[var(--z-border)] bg-[var(--z-surface)]",
        compact ? "rounded-xl p-3" : "rounded-2xl p-4",
        className,
      ].join(" ")}
    >
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (!el.duration || !Number.isFinite(el.duration)) return;
          setProgress(el.currentTime / el.duration);
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />

      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => void togglePlay()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--z-text)] text-[var(--z-bg)]"
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? (
            <span className="text-[14px] font-bold">Ⅱ</span>
          ) : (
            <span className="ml-0.5 text-[14px]">▶</span>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold tracking-[-0.01em]">
            ♪ {track.title}
          </p>
          {track.artist ? (
            <p className="truncate text-[11px] text-[var(--z-muted)]">
              {track.artist}
            </p>
          ) : null}
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--z-surface-soft)]">
            <div
              className="h-full bg-[var(--z-text)] transition-[width] duration-150"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-1">
          <button
            type="button"
            onClick={() => void onDownload()}
            disabled={downloading || !preview}
            className="rounded-full border border-[var(--z-border)] px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-40"
          >
            {downloading ? "Saving…" : "Save preview"}
          </button>
          {track.url ? (
            <a
              href={track.url}
              target="_blank"
              rel="noreferrer"
              className="text-center text-[10px] font-semibold text-[var(--z-muted)] underline underline-offset-2"
            >
              Open in Spotify
            </a>
          ) : null}
        </div>
      </div>

      <div className="mt-3">
        <MusicVisualizer analyser={analyser} active={playing} />
      </div>

      {error ? (
        <div className="mt-3">
          <InlineAlert tone="warning" onDismiss={() => setError(null)}>
            {error}
          </InlineAlert>
        </div>
      ) : (
        <p className="mt-2 text-[10px] text-[var(--z-muted)]">
          Spotify Web API · 30s previews · full tracks open in Spotify
        </p>
      )}
    </div>
  );
}
