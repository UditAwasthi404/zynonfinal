import type { DmStreak } from "@/lib/types";
import { FlameIcon, HourglassIcon } from "@/components/ui/icons";

/** Flame + count next to a chat; hourglass when the streak is at risk. */
export function StreakBadge({
  streak,
  className = "",
}: {
  streak?: DmStreak | null;
  className?: string;
}) {
  if (!streak || streak.count < 1) return null;
  const title = streak.atRisk
    ? `${streak.count}-day streak ends in ${streak.hoursLeft}h — message to keep it`
    : `${streak.count}-day streak`;
  return (
    <span
      className={[
        "z-streak inline-flex shrink-0 items-center gap-0.5 text-[12px] font-semibold tabular-nums",
        streak.atRisk ? "text-[var(--z-muted)]" : "text-[var(--z-text)]",
        className,
      ].join(" ")}
      title={title}
      aria-label={title}
    >
      <FlameIcon size={12} />
      {streak.count}
      {streak.atRisk ? <HourglassIcon size={11} /> : null}
    </span>
  );
}

/** Thread banner shown when the streak is about to run out. */
export function StreakWarning({
  streak,
  name,
}: {
  streak?: DmStreak | null;
  name: string;
}) {
  if (!streak?.atRisk) return null;
  return (
    <div
      role="status"
      className="z-streak-warn flex shrink-0 items-center justify-center gap-1.5 border-b border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-1.5 text-center text-[12px] font-medium"
    >
      <HourglassIcon size={12} className="shrink-0" />
      <span>
        Your {streak.count}-day{" "}
        <FlameIcon size={12} className="inline-block align-[-2px]" /> streak with{" "}
        {name} ends in{" "}
        {streak.hoursLeft < 1 ? "under an hour" : `${streak.hoursLeft}h`}
        {streak.waitingOnThem
          ? ` — waiting for ${name} to reply`
          : " — send a message to keep it"}
      </span>
    </div>
  );
}
