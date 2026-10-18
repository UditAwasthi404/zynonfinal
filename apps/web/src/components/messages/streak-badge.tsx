import type { DmStreak } from "@/lib/types";

/** 🔥N next to a chat; ⏳ when nobody has kept it going today. */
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
      <span aria-hidden>🔥</span>
      {streak.count}
      {streak.atRisk ? <span aria-hidden>⏳</span> : null}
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
      className="z-streak-warn shrink-0 border-b border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-1.5 text-center text-[12px] font-medium"
    >
      ⏳ Your {streak.count}-day 🔥 streak with {name} ends in{" "}
      {streak.hoursLeft < 1 ? "under an hour" : `${streak.hoursLeft}h`}
      {streak.waitingOnThem
        ? ` — waiting for ${name} to reply`
        : " — send a message to keep it"}
    </div>
  );
}
