/**
 * Nest API base URL (includes `/api`).
 *
 * Single Vercel project (Services):
 * - Production browser: same-origin `/api` (public rewrite → backend)
 * - Server-side: `BACKEND_URL` binding (injected by Vercel; do not set manually)
 * - Mobile / local override: `NEXT_PUBLIC_API_URL=https://YOUR_APP.vercel.app/api`
 *
 * Local turbo/next without Vercel: defaults to Nest on :3001.
 */
export function getApiBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  if (typeof window === "undefined" && process.env.BACKEND_URL) {
    return new URL("/api", process.env.BACKEND_URL).toString().replace(/\/$/, "");
  }

  if (typeof window !== "undefined") {
    return "/api";
  }

  return "http://localhost:3001/api";
}

/** Origin that serves `/uploads` and Socket.IO (API host without `/api`). */
export function getApiOrigin(): string {
  const base = getApiBaseUrl();
  const stripped = base.replace(/\/api\/?$/, "");
  if (stripped) return stripped;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:3001";
}
