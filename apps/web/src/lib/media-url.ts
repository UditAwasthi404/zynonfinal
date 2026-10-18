import { getPref } from "@/lib/prefs";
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

export type CloudinaryTransform = {
  /** Max width in px (c_limit). */
  w?: number;
  /** Poster frame at second 0 for videos. */
  poster?: boolean;
  /** Lower quality for data-saver. */
  low?: boolean;
};

/**
 * Insert Cloudinary delivery transforms after `/upload/`.
 * Non-Cloudinary URLs are returned unchanged.
 */
export function cld(
  url: string | null | undefined,
  opts: CloudinaryTransform = {},
): string {
  const raw = mediaUrl(url);
  if (!raw || !raw.includes("res.cloudinary.com") || !raw.includes("/upload/")) {
    return raw;
  }
  if (/\/upload\/(?:[^/]+,)*[cfqaw]_[^/]+\//.test(raw)) {
    return raw;
  }
  const saver = getPref("dataSaver");
  const low = opts.low || saver;
  const w = saver ? Math.min(opts.w ?? 720, 720) : opts.w;
  const parts: string[] = ["f_auto", low ? "q_auto:low" : "q_auto", "c_limit"];
  if (w) parts.push(`w_${w}`);
  if (opts.poster) parts.push("so_0");
  const out = raw.replace("/upload/", `/upload/${parts.join(",")}/`);
  // A video URL with so_0 still serves video/mp4; the extension picks the
  // format, so posters must end in an image extension to be an <img>/poster.
  return opts.poster ? out.replace(/\.(mp4|mov|webm|m4v|m3u8)(\?|$)/i, ".jpg$2") : out;
}

/** Common sizes used across the product. */
export const CldSize = {
  avatar: 96,
  grid: 400,
  feed: 1080,
  reelPoster: 720,
} as const;
