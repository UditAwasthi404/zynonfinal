/**
 * Resolve the Nest API base URL for browser and server runtimes.
 *
 * - Explicit `NEXT_PUBLIC_API_URL` wins (local `.env.local`, custom domains).
 * - Server-side on Vercel uses the `BACKEND_URL` service binding (internal).
 * - Browser on the shared Vercel domain uses same-origin `/api` (public rewrite).
 * - Local `next` without env falls back to the Nest dev port.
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
