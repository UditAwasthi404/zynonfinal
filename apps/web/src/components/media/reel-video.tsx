"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { mediaUrl } from "@/lib/media-url";

export type ReelVideoHandle = {
  play: () => void;
  pause: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  setLoop: (loop: boolean) => void;
  el: () => HTMLVideoElement | null;
  currentTime: () => number;
  duration: () => number;
};

type Props = {
  src: string;
  poster?: string | null;
  className?: string;
  muted?: boolean;
  loop?: boolean;
  volume?: number;
  playbackRate?: number;
  /** Only the active reel should preload aggressively. */
  preload?: "auto" | "metadata" | "none";
  onEnded?: () => void;
  onTimeUpdate?: (pct: number) => void;
  onClick?: () => void;
};

/**
 * Native <video> for Reels — avoids Video.js remount/poster bugs that blank
 * the frame on pause or unmute.
 */
export const ReelVideo = forwardRef<ReelVideoHandle, Props>(function ReelVideo(
  {
    src,
    poster,
    className = "",
    muted = true,
    loop = true,
    volume = 1,
    playbackRate = 1,
    preload = "metadata",
    onEnded,
    onTimeUpdate,
    onClick,
  },
  ref,
) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const url = mediaUrl(src);
  const posterUrl = poster ? mediaUrl(poster) : undefined;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onTimeRef = useRef(onTimeUpdate);
  onTimeRef.current = onTimeUpdate;

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        const v = videoRef.current;
        if (!v) return;
        void v.play().catch(() => undefined);
      },
      pause: () => videoRef.current?.pause(),
      setMuted: (m) => {
        if (videoRef.current) videoRef.current.muted = m;
      },
      setVolume: (vol) => {
        if (videoRef.current) {
          videoRef.current.volume = Math.max(0, Math.min(1, vol));
        }
      },
      setPlaybackRate: (rate) => {
        if (videoRef.current) videoRef.current.playbackRate = rate;
      },
      setLoop: (l) => {
        if (videoRef.current) videoRef.current.loop = l;
      },
      el: () => videoRef.current,
      currentTime: () => videoRef.current?.currentTime ?? 0,
      duration: () => {
        const d = videoRef.current?.duration;
        return d && Number.isFinite(d) ? d : 0;
      },
    }),
    [],
  );

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
  }, [muted]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, volume));
  }, [volume]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.loop = loop;
  }, [loop]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const ended = () => onEndedRef.current?.();
    const time = () => {
      const dur = v.duration;
      if (!dur || !Number.isFinite(dur) || dur <= 0) return;
      onTimeRef.current?.((v.currentTime / dur) * 100);
    };
    v.addEventListener("ended", ended);
    v.addEventListener("timeupdate", time);
    return () => {
      v.removeEventListener("ended", ended);
      v.removeEventListener("timeupdate", time);
    };
  }, [url]);

  if (!url) return null;

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video
      ref={videoRef}
      src={url}
      poster={posterUrl}
      className={[
        "absolute inset-0 h-full w-full bg-black object-cover",
        className,
      ].join(" ")}
      playsInline
      muted={muted}
      loop={loop}
      preload={preload}
      onClick={onClick}
      // Keep the last frame painted while paused (no poster flash).
      disablePictureInPicture
      controlsList="nodownload noplaybackrate noremoteplayback"
    />
  );
});
