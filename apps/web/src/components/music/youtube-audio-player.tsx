"use client";

import { useEffect, useRef, useState } from "react";
import {
  downloadYoutubeAudioFile,
  resolveYoutubeAudio,
} from "@/lib/youtube-client-audio";
import { MusicVisualizer } from "./music-visualizer";
import { InlineAlert } from "@/components/ui/inline-alert";

export type ProfileTrack = {
  title: string;
  artist?: string | null;
  videoId: string;
  url?: string | null;
};

type Props = {
  track: ProfileTrack;
  /** Auto-load stream when mounted */
  autoResolve?: boolean;
  compact?: boolean;
  className?: string;
};

/**
 * Browser-only player: resolves YouTube audio via Piped (no backend yt-dlp),
 * plays through HTMLAudioElement + Web Audio visualizer, optional local download.
 */
export function YoutubeAudioPlayer({
  track,
  autoResolve = true,
  compact,
  className = "",
}: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setStreamUrl(null);
    setPlaying(false);
    setProgress(0);
    setError(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
  }, [track.videoId]);

  useEffect(() => {
    if (!autoResolve) return;
    void ensureStream();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.videoId, autoResolve]);

  useEffect(() => {
    return () => {
      void ctxRef.current?.close().catch(() => undefined);
      ctxRef.current = null;
      sourceRef.current = null;
      analyserRef.current = null;
    };
  }, []);

  async function ensureStream() {
    if (streamUrl) return streamUrl;
    setLoading(true);
    setError(null);
    try {
      const resolved = await resolveYoutubeAudio(track.videoId);
      setStreamUrl(resolved.url);
      return resolved.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load audio");
      return null;
    } finally {
      setLoading(false);
    }
  }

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
    const url = streamUrl ?? (await ensureStream());
    if (!url) return;
    if (!audio.src) {
      audio.crossOrigin = "anonymous";
      audio.src = url;
    }
    try {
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
    setDownloading(true);
    setError(null);
    try {
      await downloadYoutubeAudioFile(
        track.videoId,
        `${track.title}-${track.artist ?? "audio"}`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Download failed — stream host blocked the file",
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
          disabled={loading}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--z-text)] text-[var(--z-bg)] disabled:opacity-40"
          aria-label={playing ? "Pause" : "Play"}
        >
          {loading ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          ) : playing ? (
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
        <button
          type="button"
          onClick={() => void onDownload()}
          disabled={downloading || loading}
          className="shrink-0 rounded-full border border-[var(--z-border)] px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-40"
        >
          {downloading ? "Saving…" : "Download"}
        </button>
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
          Streams in your browser via public Piped APIs — no server yt-dlp.
        </p>
      )}
    </div>
  );
}
