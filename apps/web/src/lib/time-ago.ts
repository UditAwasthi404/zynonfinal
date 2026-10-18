type T = (text: string, vars?: Record<string, string | number>) => string;

/** Compact relative time ("5m ago", "3d ago"); falls back to a date. */
export function timeAgo(iso: string | Date, t: T): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return t("just now");
  if (m < 60) return t("{n}m ago", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("{n}h ago", { n: h });
  const d = Math.floor(h / 24);
  if (d < 7) return t("{n}d ago", { n: d });
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: d > 300 ? "numeric" : undefined,
  });
}
