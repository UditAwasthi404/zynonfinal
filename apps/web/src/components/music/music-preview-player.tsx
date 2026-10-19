"use client";

import { useEffect, useRef, useState } from "react";
import { MusicVisualizer } from "./music-visualizer";
import { InlineAlert } from "@/components/ui/inline-alert";
import { mediaUrl } from "@/lib/media-url";
import {
  claimPlayback,
  isCorsAudio,
  releasePlayback,
} from "@/lib/music-playback";
import { MusicIcon } from "@/components/ui/icons";

export type MusicPlayTrack = {
  title: string;
  artist?: string | null;
  /** Namespaced track id, e.g. `deezer:123` (stored in profileMusicVideoId) */
  videoId: string;
  /** Provider track page (Deezer / Apple Music) */
  url?: string | null;
  /** ~30s preview — ideally the imported, durable Zynon URL */
  previewUrl?: string | null;
};

type Props = {
  track: MusicPlayTrack;
  autoResolve?: boolean;
  compact?: boolean;
  className?: string;
};

/**
 * Plays a 30s music preview (Deezer / iTunes, imported to Zynon storage).
 * Only one player plays at a time (see `claimPlayback`).
 */
export function MusicPreviewPlayer({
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

  const preview = track.previewUrl?.trim()
    ? mediaUrl(track.previewUrl.trim())
    : null;
  const providerLabel = track.url?.includes("deezer.com")
    ? "Deezer"
    : track.url?.includes("apple.com")
      ? "Apple Music"
      : null;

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
    const audio = audioRef.current;
    return () => {
      if (audio) releasePlayback(audio);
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
      setError("No preview is available for this track.");
      return;
    }
    try {
      const cors = isCorsAudio(preview);
      if (!audio.src) {
        // Visualiser needs CORS; local /uploads (dev) plays without it.
        if (cors) audio.crossOrigin = "anonymous";
        else audio.removeAttribute("crossorigin");
        audio.src = preview;
      }
      if (cors) wireAnalyser(audio);
      if (ctxRef.current?.state === "suspended") {
        await ctxRef.current.resume();
      }
      if (audio.paused) {
        claimPlayback(audio);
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
      setError("No preview available to save.");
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
      const ext = blob.type.includes("mp4") || preview.endsWith(".m4a")
        ? "m4a"
        : "mp3";
      a.download = `${`${track.title}-${track.artist ?? "track"}`
        .replace(/[^\w.-]+/g, "_")
        .slice(0, 60)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Download failed — try again",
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
            <span className="inline-flex items-center gap-1.5">
              <MusicIcon size={14} aria-hidden />
              {track.title}
            </span>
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
              {providerLabel ? `Open in ${providerLabel}` : "Open track"}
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
          30s preview{providerLabel ? ` · via ${providerLabel}` : ""}
        </p>
      )}
    </div>
  );
}
