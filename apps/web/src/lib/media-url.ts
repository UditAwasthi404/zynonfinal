import { getApiOrigin } from "./api-base";

/**
 * Resolve media paths for <img> / <video>.
 * - Absolute https URLs (object bucket) are returned as-is
 * - Legacy `/uploads/...` paths are prefixed with the API origin
 */
export function mediaUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("blob:") || path.startsWith("data:")) return path;
  if (/^https?:\/\//i.test(path)) return path;

  const origin = getApiOrigin();
  const uploadIdx = path.indexOf("/uploads/");
  if (uploadIdx !== -1) {
    return `${origin}${path.slice(uploadIdx)}`;
  }

  return path.startsWith("/") ? `${origin}${path}` : `${origin}/${path}`;
}
