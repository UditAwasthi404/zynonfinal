"use client";

import { useState } from "react";
import { isVideoMedia } from "@/lib/media-kind";
import { mediaUrl } from "@/lib/media-url";

export type MediaKind = "IMAGE" | "VIDEO";

type MediaFrameProps = {
  src: string;
  mediaType?: MediaKind | string | null;
  alt?: string;
  className?: string;
  /** Feed / story full playback */
  mode?: "feed" | "grid" | "story" | "thumb";
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
  onEnded?: () => void;
};

function showFirstFrame(el: HTMLVideoElement) {
  try {
    // Many browsers show a blank frame at t=0 with preload=metadata
    if (el.currentTime < 0.05) el.currentTime = 0.05;
  } catch {
    /* ignore seek errors */
  }
}

export function MediaFrame({
  src,
  mediaType,
  alt = "",
  className = "",
  mode = "feed",
  autoPlay,
  muted,
  loop,
  controls,
  onEnded,
}: MediaFrameProps) {
  const url = mediaUrl(src);
  const video = isVideoMedia(mediaType, src || url);
  const [failed, setFailed] = useState(false);

  if (!url) return null;

  const feedClass =
    "mx-auto max-h-[min(70dvh,640px)] min-h-[200px] w-full object-contain bg-[#171923]";
  const gridClass = "h-full w-full object-cover bg-[#171923]";

  if (failed) {
    return (
      <div
        className={
          className ||
          (mode === "grid" || mode === "thumb"
            ? "flex h-full w-full items-center justify-center bg-[var(--z-surface-soft)] text-xs text-[var(--z-muted)]"
            : "flex min-h-[200px] w-full items-center justify-center bg-[#171923] text-sm text-white/60")
        }
      >
        Couldn’t load media
      </div>
    );
  }

  if (!video) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt={alt}
        className={
          className ||
          (mode === "grid" || mode === "thumb" ? gridClass : feedClass)
        }
        onError={() => setFailed(true)}
      />
    );
  }

  const gridLike = mode === "grid" || mode === "thumb";

  return (
    <div
      className={["relative", gridLike ? "h-full w-full" : "w-full"].join(" ")}
    >
      <video
        src={url}
        className={
          className ||
          (gridLike
            ? gridClass
            : mode === "story"
              ? "h-full w-full object-contain"
              : feedClass)
        }
        playsInline
        preload={gridLike ? "metadata" : "auto"}
        muted={muted ?? (gridLike || mode === "story" || autoPlay !== false)}
        loop={loop ?? gridLike}
        autoPlay={autoPlay ?? (mode === "story" || (!gridLike && mode === "feed"))}
        controls={controls ?? mode === "feed"}
        onEnded={onEnded}
        onLoadedData={(e) => {
          if (gridLike) showFirstFrame(e.currentTarget);
        }}
        onError={() => setFailed(true)}
      />
      {gridLike ? (
        <span
          className="pointer-events-none absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white"
          aria-hidden
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 fill-current"
            aria-hidden
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      ) : null}
    </div>
  );
}
