/**
 * Nest API base URL (must include `/api`).
 *
 * Separate Vercel projects: set `NEXT_PUBLIC_API_URL` on the web project to the
 * backend deployment, e.g. `https://zynon-api.vercel.app/api`.
 * Local: `http://localhost:3001/api` via `.env.local`.
 */
export function getApiBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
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
