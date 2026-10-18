/**
 * Instagram media geometry. Post frames are width-driven: the column width
 * is fixed and height comes ONLY from a clamped ratio, never from the
 * media's natural size — so cards never jump or reshape while loading.
 */

/** 4:5 portrait (tallest IG feed post). */
export const POST_MIN_RATIO = 4 / 5;
/** 1.91:1 landscape (widest IG feed post). */
export const POST_MAX_RATIO = 1.91;
/** Fallback when a post has no stored dimensions. */
export const DEFAULT_POST_RATIO = 4 / 5;
/** Stories + reels. */
export const STORY_RATIO = 9 / 16;

/** width / height → clamped to Instagram's feed range. */
export function clampPostRatio(ratio?: number | null): number {
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) return DEFAULT_POST_RATIO;
  return Math.min(POST_MAX_RATIO, Math.max(POST_MIN_RATIO, ratio));
}

/** Feed frame ratio for a post (first media decides; carousels share it). */
export function postFrameRatio(post: {
  aspectRatio?: number | null;
  isReel?: boolean | null;
}): number {
  if (post.isReel && !post.aspectRatio) return POST_MIN_RATIO;
  return clampPostRatio(post.aspectRatio);
}

/** Measure width/height of a picked file (image or video) in the browser. */
export async function measureFileAspect(file: Blob): Promise<number | null> {
  if (typeof window === "undefined") return null;
  const url = URL.createObjectURL(file);
  try {
    if (file.type.startsWith("video/")) {
      return await new Promise<number | null>((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.muted = true;
        const done = (r: number | null) => {
          v.removeAttribute("src");
          resolve(r);
        };
        v.onloadedmetadata = () =>
          done(v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : null);
        v.onerror = () => done(null);
        window.setTimeout(() => done(null), 8000);
        v.src = url;
      });
    }
    return await new Promise<number | null>((resolve) => {
      const img = new Image();
      img.onload = () =>
        resolve(
          img.naturalWidth && img.naturalHeight
            ? img.naturalWidth / img.naturalHeight
            : null,
        );
      img.onerror = () => resolve(null);
      img.src = url;
    });
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

/** Measure a remote media URL (used for URL-based posts). */
export async function measureUrlAspect(
  src: string,
  video: boolean,
): Promise<number | null> {
  if (typeof window === "undefined" || !src) return null;
  return new Promise<number | null>((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 8000);
    if (video) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : null);
      };
      v.onerror = () => resolve(null);
      v.src = src;
      return;
    }
    const img = new Image();
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(
        img.naturalWidth && img.naturalHeight
          ? img.naturalWidth / img.naturalHeight
          : null,
      );
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Older stories baked "♪ title" into the caption; drop it when the music chip shows. */
export function storyCaptionText(
  caption: string | null | undefined,
  musicTitle?: string | null,
): string {
  if (!caption) return "";
  if (!musicTitle) return caption;
  return caption
    .split("\n")
    .filter((line) => line.trim() !== `♪ ${musicTitle}`.trim())
    .join("\n")
    .trim();
}
