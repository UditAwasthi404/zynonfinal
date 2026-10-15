"use client";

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

function isVideo(mediaType?: MediaKind | string | null, src?: string) {
  if (mediaType === "VIDEO") return true;
  if (mediaType === "IMAGE") return false;
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(src ?? "");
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
  const video = isVideo(mediaType, src);

  if (!url) return null;

  if (!video) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt={alt}
        className={
          className ||
          (mode === "grid"
            ? "h-full w-full object-cover"
            : "mx-auto max-h-[min(70dvh,640px)] w-full object-contain")
        }
      />
    );
  }

  const gridLike = mode === "grid" || mode === "thumb";

  return (
    <div className={["relative", gridLike ? "h-full w-full" : "w-full"].join(" ")}>
      <video
        src={url}
        className={
          className ||
          (gridLike
            ? "h-full w-full object-cover"
            : mode === "story"
              ? "h-full w-full object-contain"
              : "mx-auto max-h-[min(70dvh,640px)] w-full object-contain bg-black")
        }
        playsInline
        preload={gridLike ? "metadata" : "auto"}
        muted={muted ?? (gridLike || mode === "story" || autoPlay !== false)}
        loop={loop ?? gridLike}
        autoPlay={autoPlay ?? (mode === "story" || mode === "feed")}
        controls={controls ?? mode === "feed"}
        onEnded={onEnded}
      />
      {gridLike ? (
        <span
          className="pointer-events-none absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white"
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden>
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      ) : null}
    </div>
  );
}
