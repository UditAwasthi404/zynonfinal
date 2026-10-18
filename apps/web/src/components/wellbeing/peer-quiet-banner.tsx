import type { QuietState } from "@/lib/types";

/** "Riya is in quiet mode" strip in a 1:1 chat. */
export function PeerQuietBanner({ quiet, name }: { quiet?: QuietState | null; name: string }) {
  if (!quiet?.active) return null;
  const until = quiet.until
    ? new Date(quiet.until).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;
  return (
    <div
      role="status"
      className="z-peer-quiet shrink-0 border-b border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-1.5 text-center text-[12px] font-medium text-[var(--z-muted)]"
    >
      <span aria-hidden>☾ </span>
      {name} is in quiet mode{until ? ` until ${until}` : ""} — they won&apos;t be notified right away
      {quiet.statusText ? (
        <span className="block text-[12px] font-semibold text-[var(--z-text)]">“{quiet.statusText}”</span>
      ) : null}
    </div>
  );
}
