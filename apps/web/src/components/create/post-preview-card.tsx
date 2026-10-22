"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/profile/avatar";
import { MediaBox } from "@/components/media/media-box";
import { clampPostRatio, POST_MIN_RATIO } from "@/lib/media-aspect";
import { CheckIcon, MusicIcon, WarningIcon } from "@/components/ui/icons";

/**
 * Final step of the post composer: the post exactly as it will appear in
 * the feed (frame ratio, crop, caption, location, music, tags), plus an
 * accessibility check for alt text.
 */
export function PostPreviewCard({
  username,
  avatarUrl,
  previewUrl,
  isVideo,
  ratio,
  caption,
  location,
  musicLabel,
  tagged,
  collaborators = [],
  altText,
  isReel,
  slideCount,
  onEditAlt,
}: {
  username: string;
  avatarUrl: string | null;
  previewUrl: string;
  isVideo: boolean;
  /** Chosen crop ratio; undefined → measure the media like the uploader does. */
  ratio?: number;
  caption: string;
  location: string;
  musicLabel: string | null;
  tagged: string[];
  /** Invited co-authors; shown as "you and X" (pending their accept). */
  collaborators?: string[];
  altText: string;
  isReel: boolean;
  slideCount: number;
  onEditAlt: () => void;
}) {
  const [natural, setNatural] = useState<number | null>(null);

  useEffect(() => {
    if (ratio) return;
    let alive = true;
    if (isVideo) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => {
        if (alive && v.videoWidth) setNatural(v.videoWidth / v.videoHeight);
      };
      v.src = previewUrl;
    } else {
      const img = new Image();
      img.onload = () => {
        if (alive && img.naturalWidth) setNatural(img.naturalWidth / img.naturalHeight);
      };
      img.src = previewUrl;
    }
    return () => {
      alive = false;
    };
  }, [previewUrl, isVideo, ratio]);

  const frame = isReel && !ratio ? POST_MIN_RATIO : clampPostRatio(ratio ?? natural);
  const missingAlt = !isVideo && !altText.trim();

  return (
    <div className="mx-auto w-full max-w-[420px] space-y-3">
      <article
        aria-label="Post preview"
        className="overflow-hidden rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)]"
      >
        <header className="flex items-center gap-3 px-3.5 py-2.5">
          <Avatar src={avatarUrl} name={username} size="sm" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[13px] font-semibold">
              {username}
              {collaborators.length ? (
                <>
                  <span className="font-normal text-[var(--z-muted)]"> and </span>
                  {collaborators.length === 1
                    ? collaborators[0]
                    : `${collaborators.length} others`}
                </>
              ) : null}
            </p>
            {location.trim() ? (
              <p className="truncate text-[11px] text-[var(--z-muted)]">{location.trim()}</p>
            ) : musicLabel ? (
              <p className="flex items-center gap-1 truncate text-[11px] text-[var(--z-muted)]">
                <MusicIcon size={12} className="shrink-0" aria-hidden />
                {musicLabel}
              </p>
            ) : null}
          </div>
          {isReel ? (
            <span className="ml-auto rounded-full bg-[var(--z-text)] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[var(--z-bg)]">
              REEL
            </span>
          ) : null}
        </header>
        <MediaBox ratio={frame} className="bg-black">
          {isVideo ? (
            <video
              src={previewUrl}
              className="absolute inset-0 h-full w-full object-cover"
              muted
              loop
              autoPlay
              playsInline
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={altText.trim() || ""}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          {slideCount > 1 ? (
            <span className="absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
              1/{slideCount}
            </span>
          ) : null}
          {musicLabel ? (
            <span className="absolute inset-x-3 bottom-3 flex max-w-max items-center gap-1.5 truncate rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
              <MusicIcon size={12} className="shrink-0" aria-hidden />
              {musicLabel}
            </span>
          ) : null}
          {tagged.length > 0 ? (
            <span
              className="absolute bottom-3 right-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white"
              title={`${tagged.length} tagged`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
                <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4.4 0-8 2.2-8 5v1h16v-1c0-2.8-3.6-5-8-5Z" />
              </svg>
            </span>
          ) : null}
        </MediaBox>
        <div className="space-y-1 px-3.5 py-3 text-[13px]">
          {caption.trim() ? (
            <p className="whitespace-pre-wrap break-words">
              <span className="mr-1.5 font-semibold">{username}</span>
              {caption.trim()}
            </p>
          ) : (
            <p className="text-[var(--z-muted)]">No caption</p>
          )}
          {tagged.length > 0 ? (
            <p className="text-[12px] text-[var(--z-muted)]">
              with {tagged.slice(0, 3).map((u) => `@${u}`).join(", ")}
              {tagged.length > 3 ? ` and ${tagged.length - 3} more` : ""}
            </p>
          ) : null}
        </div>
      </article>

      <div
        role="status"
        className={[
          "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12px]",
          missingAlt
            ? "border-[var(--z-border-strong)] bg-[var(--z-surface-soft)]"
            : "border-[var(--z-border)]",
        ].join(" ")}
      >
        <span aria-hidden className="shrink-0 leading-none text-[var(--z-muted)]">
          {missingAlt ? <WarningIcon size={16} /> : <CheckIcon size={16} className="text-[var(--z-accent-text)]" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {isVideo ? "Video" : missingAlt ? "No alt text yet" : "Alt text added"}
          </p>
          <p className="text-[var(--z-muted)]">
            {isVideo
              ? "Captions in the post help people who can’t hear the audio."
              : missingAlt
                ? "Screen readers will only announce “photo”. A short description helps blind and low-vision people."
                : altText.trim()}
          </p>
        </div>
        {!isVideo ? (
          <button
            type="button"
            onClick={onEditAlt}
            className="shrink-0 font-semibold text-[var(--z-text)] underline-offset-2 hover:underline"
          >
            {missingAlt ? "Add" : "Edit"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
