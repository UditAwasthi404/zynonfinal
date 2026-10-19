import type { QuietState } from "@/lib/types";
import { MoonIcon } from "@/components/ui/icons";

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
      <MoonIcon size={14} aria-hidden className="mr-1 inline-block align-[-2px]" />
      {name} is in quiet mode{until ? ` until ${until}` : ""} — they won&apos;t be notified right away
      {quiet.statusText ? (
        <span className="block text-[12px] font-semibold text-[var(--z-text)]">“{quiet.statusText}”</span>
      ) : null}
    </div>
  );
}
