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
  const milestone = streak.count >= 100 ? "💯" : streak.count >= 30 ? "🏆" : streak.count >= 7 ? "✨" : null;
  const title = streak.atRisk
    ? `${streak.count}-day streak ends in ${streak.hoursLeft}h — message to keep it`
    : `${streak.count}-day streak`;
  return (
    <span
      className={[
        "z-streak inline-flex h-5 shrink-0 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
        streak.atRisk
          ? "bg-[color-mix(in_srgb,var(--z-warning)_14%,transparent)] text-[var(--z-warning)]"
          : "bg-[color-mix(in_srgb,#ff8a3d_14%,transparent)] text-[#e8590c] dark:text-[#ffa45c]",
        className,
      ].join(" ")}
      title={title}
      aria-label={title}
    >
      <FlameIcon size={11} />
      {streak.count}
      {milestone ? <span aria-hidden className="text-[10px] leading-none">{milestone}</span> : null}
      {streak.atRisk ? (
        <>
          <HourglassIcon size={10} />
          <span className="text-[10px]">{streak.hoursLeft < 1 ? "<1h" : `${streak.hoursLeft}h`}</span>
        </>
      ) : null}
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
