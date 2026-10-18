/**
 * Instagram media geometry (mirrors apps/web/src/lib/media-aspect.ts).
 * Frames are width-driven; height comes only from a clamped ratio.
 */
export const POST_MIN_RATIO = 4 / 5;
export const POST_MAX_RATIO = 1.91;
export const DEFAULT_POST_RATIO = 4 / 5;
export const STORY_RATIO = 9 / 16;

export function clampPostRatio(ratio?: number | null): number {
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) return DEFAULT_POST_RATIO;
  return Math.min(POST_MAX_RATIO, Math.max(POST_MIN_RATIO, ratio));
}

export function postFrameRatio(post: {
  aspectRatio?: number | null;
  isReel?: boolean | null;
}): number {
  if (post.isReel && !post.aspectRatio) return POST_MIN_RATIO;
  return clampPostRatio(post.aspectRatio);
}

/** Ratio from an ImagePicker asset (width/height are reported by the OS). */
export function assetRatio(asset?: {
  width?: number | null;
  height?: number | null;
} | null): number | undefined {
  if (!asset?.width || !asset?.height) return undefined;
  return asset.width / asset.height;
}
