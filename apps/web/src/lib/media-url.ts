import { getApiOrigin } from "./api-base";

function apiOrigin() {
  return getApiOrigin();
}

/**
 * Resolve API-relative upload paths (and legacy absolute /uploads/ URLs)
 * to absolute URLs for <img> / media tags.
 */
export function mediaUrl(path: string | null | undefined): string {
  if (!path) return "";
  if (path.startsWith("blob:") || path.startsWith("data:")) return path;

  // Prefer current API host for anything under /uploads/
  const uploadIdx = path.indexOf("/uploads/");
  if (uploadIdx !== -1) {
    return `${apiOrigin()}${path.slice(uploadIdx)}`;
  }

  if (/^https?:\/\//i.test(path)) return path;

  return path.startsWith("/")
    ? `${apiOrigin()}${path}`
    : `${apiOrigin()}/${path}`;
}
