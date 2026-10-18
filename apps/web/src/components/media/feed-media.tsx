"use client";

import { useRef, type ReactNode } from "react";
import type { PostItem, PostMediaItem } from "@/lib/types";
import { postFrameRatio } from "@/lib/media-aspect";
import { useInView } from "@/hooks/use-in-view";
import { useAutoMusic } from "@/hooks/use-auto-music";
import { MusicChip } from "@/components/music/music-chip";
import { MediaBox } from "./media-box";
import { MediaFrame } from "./media-frame";
import { getPref } from "@/lib/prefs";

export function postSlides(post: Pick<PostItem, "media" | "imageUrl" | "mediaType">): PostMediaItem[] {
  return post.media?.length
    ? [...post.media].sort((a, b) => a.sortOrder - b.sortOrder)
    : [{ url: post.imageUrl, mediaType: post.mediaType ?? "IMAGE", sortOrder: 0 }];
}

type Props = {
  post: PostItem;
  /** Active carousel index (all slides share the first item's ratio). */
  slide?: number;
  className?: string;
  /** Overlays (carousel arrows, badges, heart burst…). */
  children?: ReactNode;
  onClick?: () => void;
  onDoubleClick?: () => void;
  /** Disable autoplay music (e.g. inside a modal that has its own). */
  music?: boolean;
};

/**
 * Instagram feed media: fixed-ratio frame (clamped 1.91:1 … 4:5 from the
 * first media's stored ratio), cover-fit slides, and the post's attached
 * song auto-playing while ≥60% of the frame is on screen.
 */
export function FeedMedia({
  post,
  slide = 0,
  className = "",
  children,
  onClick,
  onDoubleClick,
  music = true,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const slides = postSlides(post);
  const active = slides[Math.min(slide, slides.length - 1)] ?? slides[0]!;
  const inView = useInView(boxRef, 0.6);
  const autoplayOn = getPref("autoplay");
  const hasSong = music && Boolean(post.audioUrl);
  const song = useAutoMusic(`post:${post.id}`, hasSong ? post.audioUrl : null, inView);
  const isVideo = active.mediaType === "VIDEO";

  return (
    <MediaBox
      ref={boxRef}
      ratio={postFrameRatio(post)}
      className={["group select-none bg-[#0c0e12]", className].join(" ")}
      onClick={onClick}
      onDoubleClick={(e) => {
        if (!onDoubleClick) return;
        e.preventDefault();
        e.stopPropagation();
        onDoubleClick();
      }}
    >
      <MediaFrame
        key={`${active.url}-${slide}`}
        src={active.url}
        mediaType={active.mediaType}
        alt={post.altText ?? post.caption ?? "Post"}
        mode="feed"
        autoPlay={isVideo && autoplayOn}
        active={isVideo && autoplayOn ? inView : undefined}
        muted
        loop
        controls={isVideo && !autoplayOn}
        volume={post.audioUrl ? 0.25 : 1}
        className="transition-transform duration-700 group-hover:scale-[1.02]"
      />
      {children}
      {hasSong ? (
        <MusicChip
          className="absolute inset-x-3 bottom-3 z-[6]"
          title={post.audioTitle?.trim() || "Original audio"}
          playing={song.playing}
          soundOn={song.soundOn}
          blocked={song.blocked}
          onToggleSound={song.toggleSound}
        />
      ) : null}
    </MediaBox>
  );
}
