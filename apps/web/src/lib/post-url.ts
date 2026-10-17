/** Canonical path for a single post (share links, deep links, navigation). */
export function postPath(postId: string): string {
  return `/p/${encodeURIComponent(postId)}`;
}

export function postAbsoluteUrl(postId: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}${postPath(postId)}`;
}
