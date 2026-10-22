"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import {
  IKVideoPlayer,
  type IKVideoPlayerRef,
  type Player,
} from "@imagekit/video-player/react";
import "@imagekit/video-player/styles.css";
import { getImagekitId, isImagekitUrl } from "@/lib/imagekit";
import { mediaUrl } from "@/lib/media-url";

export type IkVideoHandle = {
  getPlayer: () => Player | null;
  play: () => void;
  pause: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  el: () => HTMLVideoElement | null;
};

type Props = {
  src: string;
  poster?: string | null;
  className?: string;
  /** feed = IG-style card · reel = full-bleed immersive · plain = bare */
  variant?: "feed" | "reel" | "plain";
  /** How the video fills its (fixed) frame. */
  fit?: "cover" | "contain";
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
  volume?: number;
  preload?: "auto" | "metadata" | "none";
  onReady?: (player: Player) => void;
  onClick?: () => void;
};

/**
 * ImageKit Video Player (Video.js) wrapper for posts + reels.
 * Works with Cloudinary / absolute MP4 URLs; ImageKit-specific features
 * (ABS, seek thumbs) enable automatically for ik.imagekit.io sources.
 */
function cloudinaryVideoPoster(u: string): string | null {
  const m = u.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)\.(mp4|mov|webm|m4v)(\?.*)?$/i);
  return m ? `${m[1]}so_0,f_jpg,q_auto/${m[2]}.jpg` : null;
}

export const IkVideo = forwardRef<IkVideoHandle, Props>(function IkVideo(
  {
    src,
    poster,
    className = "",
    variant = "feed",
    fit = "cover",
    autoPlay = false,
    muted = true,
    loop = true,
    controls,
    volume = 1,
    preload = "auto",
    onReady,
    onClick,
  },
  ref,
) {
  const playerRef = useRef<IKVideoPlayerRef>(null);
  const url = mediaUrl(src);
  // The ImageKit player falls back to `<src>/ik-thumbnail.jpg` when no poster
  // is given — that path only exists on ImageKit, so on Cloudinary videos it
  // 404s and is blocked by ORB. Derive a real first-frame poster instead.
  const posterUrl = poster
    ? mediaUrl(poster)
    : cloudinaryVideoPoster(url) ?? undefined;
  const onIk = isImagekitUrl(url);

  const ikOptions = useMemo(
    () => ({
      imagekitId: getImagekitId(),
      seekThumbnails: onIk,
      floatingWhenNotVisible: null as null,
      hideContextMenu: true,
    }),
    [onIk],
  );

  const source = useMemo(
    () => ({
      src: url,
      ...(posterUrl ? { poster: { src: posterUrl } } : {}),
    }),
    [url, posterUrl],
  );

  const showControls =
    controls ?? (variant === "feed" ? true : variant === "reel" ? false : true);

  // Keep mute/loop/preload OUT of reactive options — Video.js remounts when
  // options identity changes and blanks the frame (pause / unmute / speed).
  const videoJsOptions = useMemo(
    () => ({
      controls: showControls,
      autoplay: autoPlay ? ("muted" as const) : false,
      muted: true,
      loop: true,
      preload: "auto" as const,
      // Never `fluid`: that sizes the player from the video's own ratio,
      // which reshapes feed cards. The parent frame owns the shape.
      fluid: false,
      fill: variant === "reel" || variant === "feed",
      playsinline: true,
      bigPlayButton: variant !== "reel",
      // Keep the control bar component even for reels (hidden via
      // `controls: false`): the ImageKit plugin looks up its children and
      // throws "reading 'getChild'" when the bar is disabled outright.
      controlBar: {
        pictureInPictureToggle: false,
      },
    }),
    [showControls, autoPlay, variant],
  );

  useImperativeHandle(
    ref,
    () => ({
      getPlayer: () => playerRef.current?.getPlayer() ?? null,
      play: () => {
        const p = playerRef.current?.getPlayer();
        void p?.play()?.catch(() => undefined);
      },
      pause: () => playerRef.current?.getPlayer()?.pause(),
      setMuted: (m: boolean) => {
        const p = playerRef.current?.getPlayer();
        if (p) p.muted(m);
      },
      setVolume: (v: number) => {
        const p = playerRef.current?.getPlayer();
        if (p) p.volume(Math.max(0, Math.min(1, v)));
      },
      setPlaybackRate: (rate: number) => {
        const p = playerRef.current?.getPlayer();
        if (p) p.playbackRate(rate);
      },
      el: () => {
        const p = playerRef.current?.getPlayer();
        if (!p) return null;
        try {
          // Video.js tech HTMLVideoElement
          const tech = (p as Player & { tech?: (s?: boolean) => { el?: () => HTMLElement } }).tech?.(true);
          const node = tech?.el?.();
          return node instanceof HTMLVideoElement ? node : null;
        } catch {
          return null;
        }
      },
    }),
    [],
  );

  // Sync muted / volume / loop when props change after mount (no remount)
  useEffect(() => {
    const p = playerRef.current?.getPlayer();
    if (!p) return;
    p.muted(muted);
  }, [muted]);

  useEffect(() => {
    const p = playerRef.current?.getPlayer();
    if (!p) return;
    p.volume(Math.max(0, Math.min(1, volume)));
  }, [volume]);

  useEffect(() => {
    const p = playerRef.current?.getPlayer();
    if (!p) return;
    p.loop(loop);
  }, [loop]);

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    const tick = () => {
      if (cancelled) return;
      const p = playerRef.current?.getPlayer();
      if (p) {
        onReady?.(p);
        return;
      }
      if (tries++ < 40) window.setTimeout(tick, 50);
    };
    tick();
    return () => {
      cancelled = true;
    };
  }, [url, onReady]);

  if (!url) return null;

  return (
    <div
      className={[
        "ik-video relative overflow-hidden bg-black",
        variant === "reel" ? "ik-video--reel h-full w-full" : "",
        variant === "feed" ? "ik-video--feed h-full w-full" : "",
        fit === "contain" ? "ik-video--contain" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={onClick}
    >
      <IKVideoPlayer
        ref={playerRef}
        ikOptions={ikOptions}
        videoJsOptions={videoJsOptions}
        source={source}
      />
    </div>
  );
});
