"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { isVideoMedia } from "@/lib/media-kind";
import { cld, CldSize, mediaUrl } from "@/lib/media-url";
import type { IkVideo as IkVideoT, IkVideoHandle } from "@/components/media/ik-video-player";
import { LazyIkVideo as IkVideo } from "@/components/media/lazy-ik-video";

export type MediaKind = "IMAGE" | "VIDEO";

type MediaFrameProps = {
  src: string;
  mediaType?: MediaKind | string | null;
  alt?: string;
  /** Extra classes for the media element (transitions, hover scale…). */
  className?: string;
  /**
   * feed = post card / detail · grid = profile & explore tiles ·
   * story = 9:16 viewer · thumb = small previews (messages, sheets)
   */
  mode?: "feed" | "grid" | "story" | "thumb";
  /** cover (default, Instagram) or contain (lightbox / letterboxed panels). */
  fit?: "cover" | "contain";
  autoPlay?: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
  /** 0–1; ducked when a post has attached music */
  volume?: number;
  poster?: string | null;
  onEnded?: () => void;
  /**
   * Feed only: play while true, pause otherwise (visibility-driven, so only
   * the on-screen video plays). Undefined keeps plain `autoPlay` behaviour.
   */
  active?: boolean;
};

const SRCSET: Partial<Record<NonNullable<MediaFrameProps["mode"]>, { widths: number[]; sizes: string }>> = {
  grid: { widths: [200, 300, 400, 640], sizes: "(min-width: 768px) 300px, 34vw" },
  thumb: { widths: [160, 320], sizes: "160px" },
  feed: { widths: [480, 828, 1080], sizes: "(min-width: 768px) 470px, 100vw" },
};

/** Feed video that plays only while `active`; off-screen ones stay paused. */
function FeedVideo({
  active,
  ...props
}: React.ComponentProps<typeof IkVideoT> & { active?: boolean }) {
  const ref = useRef<IkVideoHandle>(null);
  const activeRef = useRef(active);
  // Stable: IkVideo re-runs its ready effect when this identity changes.
  const onReady = useCallback((player: Parameters<NonNullable<typeof props.onReady>>[0]) => {
    if (activeRef.current) void player.play()?.catch(() => undefined);
  }, []);
  useEffect(() => {
    activeRef.current = active;
    if (active === undefined) return;
    if (active) {
      ref.current?.play();
    } else {
      ref.current?.pause();
    }
  }, [active]);
  const posterSrc = props.poster ? mediaUrl(props.poster) : null;
  // The poster sits under the player permanently: it paints as soon as the
  // post renders (LCP) instead of waiting for the lazily loaded player.
  const poster = posterSrc ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={posterSrc}
      alt=""
      aria-hidden
      decoding="async"
      className="pointer-events-none absolute inset-0 h-full w-full object-cover"
    />
  ) : null;
  return (
    <>
    {poster}
    <Suspense fallback={null}>
    {/* Positioned so the player stacks above the poster. */}
    <div className={posterSrc ? "z-feed-vjs absolute inset-0" : "absolute inset-0"}>
    <IkVideo
      ref={ref}
      {...props}
      // Our <img> above is the poster (and the LCP); the player stays
      // transparent until frames render instead of repainting a second one.
      poster={posterSrc ? null : props.poster}
      autoPlay={active === undefined ? props.autoPlay : false}
      // Don't download every feed video up front; play() fetches on demand.
      // (Kept constant — changing it would re-init the Video.js player.)
      preload={active === undefined ? "auto" : "metadata"}
      onReady={active === undefined ? props.onReady : onReady}
    />
    </div>
    </Suspense>
    </>
  );
}

function showFirstFrame(el: HTMLVideoElement) {
  try {
    if (el.currentTime < 0.05) el.currentTime = 0.05;
  } catch {
    /* ignore seek errors */
  }
}

/**
 * Media that FILLS its parent frame (`absolute inset-0`).
 *
 * The parent decides the shape — a `MediaBox` with a fixed ratio, a square
 * grid tile, a 9:16 story frame — so the media's natural size can never
 * change the widget's height. Parents must be `position: relative` with a
 * definite size. A blurred low-res preview (Cloudinary) or neutral surface
 * shows until the media is ready.
 */
export function MediaFrame({
  src,
  mediaType,
  alt = "",
  className = "",
  mode = "feed",
  fit = "cover",
  autoPlay,
  muted,
  loop,
  controls,
  volume,
  poster,
  onEnded,
  active,
}: MediaFrameProps) {
  const url = mediaUrl(src);
  const video = isVideoMedia(mediaType, src || url);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const gridLike = mode === "grid" || mode === "thumb";
  const fitClass = fit === "contain" ? "object-contain" : "object-cover";

  // Cached images can finish before hydration attaches onLoad.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth > 0) setLoaded(true);
  }, []);

  if (!url) {
    return <div className="absolute inset-0 bg-[var(--z-surface-soft)]" />;
  }

  if (failed) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[var(--z-surface-soft)] text-xs text-[var(--z-muted)]">
        Couldn’t load media
      </div>
    );
  }

  if (!video) {
    const full = cld(url, { w: gridLike ? CldSize.grid : CldSize.feed });
    const tiny = cld(url, { w: 32, low: true });
    const hasTiny = tiny !== url && tiny !== full;
    // Responsive widths so a 130 px phone grid tile doesn't fetch a 400 px
    // image and a 390 px feed card doesn't fetch 1080 px at DPR 2.
    const plan = SRCSET[mode];
    const srcSet =
      plan && full !== url
        ? plan.widths.map((w) => `${cld(url, { w })} ${w}w`).join(", ")
        : undefined;
    return (
      <div className="absolute inset-0 overflow-hidden bg-[var(--z-surface-soft)]">
        {hasTiny && !loaded ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={tiny}
            alt=""
            aria-hidden
            loading={mode === "story" ? "eager" : "lazy"}
            className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl"
          />
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={full}
          srcSet={srcSet}
          sizes={srcSet ? plan?.sizes : undefined}
          alt={alt}
          loading={mode === "story" ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className={[
            "absolute inset-0 h-full w-full transition-opacity duration-300",
            fitClass,
            loaded ? "opacity-100" : "opacity-0",
            className,
          ].join(" ")}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  // Posts (feed): ImageKit player, forced to fill the fixed frame.
  if (mode === "feed") {
    const autoPoster = cld(url, { poster: true, w: 720 });
    return (
      <div className="absolute inset-0 bg-black">
        <FeedVideo
          active={active}
          src={url}
          poster={poster ?? (autoPoster !== url ? autoPoster : null)}
          variant="feed"
          fit={fit}
          autoPlay={autoPlay ?? true}
          muted={muted ?? true}
          loop={loop ?? true}
          controls={controls ?? false}
          volume={volume}
          className={["h-full w-full", className].join(" ")}
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 bg-black">
      <video
        src={url}
        poster={poster ? mediaUrl(poster) : undefined}
        className={["absolute inset-0 h-full w-full", fitClass, className].join(
          " ",
        )}
        playsInline
        preload={gridLike ? "metadata" : "auto"}
        muted={muted ?? (gridLike || mode === "story" || autoPlay !== false)}
        loop={loop ?? gridLike}
        autoPlay={autoPlay ?? mode === "story"}
        controls={controls ?? false}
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
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden>
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
      ) : null}
    </div>
  );
}
