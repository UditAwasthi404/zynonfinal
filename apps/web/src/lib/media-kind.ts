import type { MediaKind } from "@/lib/types";

/** Align with backend `inferMediaType` — Cloudinary video paths have no file ext. */
export function isVideoMedia(
  mediaType?: MediaKind | string | null,
  src?: string | null,
): boolean {
  if (mediaType === "VIDEO") return true;
  if (mediaType === "IMAGE") return false;
  const url = src ?? "";
  return (
    /\/video\/upload\//i.test(url) ||
    /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)
  );
}

export function inferMediaKind(
  src?: string | null,
  mediaType?: MediaKind | string | null,
  mime?: string | null,
): MediaKind {
  if (mime?.startsWith("video/")) return "VIDEO";
  if (mime?.startsWith("image/")) return "IMAGE";
  return isVideoMedia(mediaType, src) ? "VIDEO" : "IMAGE";
}
