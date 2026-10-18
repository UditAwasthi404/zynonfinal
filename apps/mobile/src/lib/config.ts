import Constants from "expo-constants";
import { Platform } from "react-native";

function defaultHost() {
  // Android emulator → host machine loopback
  if (Platform.OS === "android") return "10.0.2.2";
  return "localhost";
}

const extra = Constants.expoConfig?.extra as
  | { apiUrl?: string }
  | undefined;

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  extra?.apiUrl ??
  `http://${defaultHost()}:3001/api`;

export function mediaUrl(path: string | null | undefined) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path) || path.startsWith("blob:") || path.startsWith("file:"))
    return path;
  const base = API_URL.replace(/\/api\/?$/, "");
  // Legacy local `/uploads/...` paths; new media is absolute bucket HTTPS
  return path.startsWith("/") ? `${base}${path}` : `${base}/${path}`;
}

/** Match backend / web — Cloudinary video delivery has no file extension. */
export function isVideoMedia(
  mediaType?: string | null,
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

/**
 * Cloudinary delivery transform (f_auto,q_auto,c_limit,w_N) inserted after
 * `/upload/`. Non-Cloudinary or already-transformed URLs pass through.
 */
export function cld(path: string | null | undefined, opts: { w?: number } = {}) {
  const raw = mediaUrl(path);
  if (!raw.includes("res.cloudinary.com") || !raw.includes("/upload/")) return raw;
  if (/\/upload\/(?:[^/]+,)*[cfqaw]_[^/]+\//.test(raw)) return raw;
  const parts = ["f_auto", "q_auto", "c_limit"];
  if (opts.w) parts.push(`w_${Math.round(opts.w)}`);
  return raw.replace("/upload/", `/upload/${parts.join(",")}/`);
}
