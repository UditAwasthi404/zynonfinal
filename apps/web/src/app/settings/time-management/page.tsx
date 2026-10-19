"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { UsageSummary, UserSettings } from "@/lib/types";
import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
  SettingsSection,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { toast } from "@/components/ui/toaster";
import { SETTINGS_EVENT, formatDuration } from "@/components/wellbeing/usage-tracker";
import { MoonIcon } from "@/components/ui/icons";

const LIMITS = [0, 15, 30, 45, 60, 90, 120, 180];
const DAY_LABEL = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });

function toHHMM(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}
function fromHHMM(v: string) {
  const [h, m] = v.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}
function fmtUntil(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
/** Next 8:00 AM IST as ISO. */
function nextMorning() {
  const now = Date.now();
  const istNow = now + 330 * 60_000;
  const dayStart = Math.floor(istNow / 86_400_000) * 86_400_000;
  let t = dayStart + 8 * 3600_000;
  if (t <= istNow) t += 86_400_000;
  return new Date(t - 330 * 60_000).toISOString();
}

export default function TimeManagementPage() {
  const t = useT();
  const [s, setS] = useState<UserSettings | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api.getSettings(), api.getUsage(7)])
      .then(([settings, u]) => {
        if (!alive) return;
        setS(settings);
        setStatus(settings.quietStatusText ?? "");
        setUsage(u);
      })
      .catch((err) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Failed to load");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function patch(input: Partial<UserSettings>, msg?: string) {
    try {
      const next = await api.updateSettings(input);
      setS(next);
      window.dispatchEvent(new Event(SETTINGS_EVENT));
      if (msg) toast.success(msg);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save");
    }
  }

  const quiet = s?.quiet;
  const scheduleOn = s?.quietScheduleStart != null && s?.quietScheduleEnd != null;
  const max = Math.max(60, ...(usage?.days.map((d) => d.seconds) ?? [0]));
  const limitS = (s?.dailyLimitMinutes ?? 0) * 60;

  return (
    <SettingsPage
      title="Time management"
      description="See how much time you spend on Zynon, set a daily limit, and go quiet when you need to focus."
    >
      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

      <SettingsSection title="Your time">
        <SettingsCard>
          <div className="p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">Today</p>
                <p className="font-display text-3xl font-bold tabular-nums">
                  {usage ? formatDuration(usage.todaySeconds) : "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">Daily average</p>
                <p className="text-lg font-semibold tabular-nums">{usage ? formatDuration(usage.averageSeconds) : "—"}</p>
              </div>
            </div>
            <div className="z-usage-chart relative mt-5 flex h-32 items-end gap-2" aria-label="Last 7 days">
              {limitS > 0 && limitS <= max ? (
                <div
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--z-muted)]/60"
                  style={{ bottom: `${(limitS / max) * 100}%` }}
                  aria-hidden
                />
              ) : null}
              {(usage?.days ?? Array.from({ length: 7 }, (_, i) => ({ day: String(i), seconds: 0 }))).map((d, i, arr) => {
                const today = i === arr.length - 1;
                return (
                  <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <div
                      title={formatDuration(d.seconds)}
                      className={[
                        "w-full max-w-9 rounded-t-md transition-[height]",
                        today ? "bg-[var(--z-accent)]" : "bg-[var(--z-text)]/25",
                      ].join(" ")}
                      style={{ height: `${Math.max(3, (d.seconds / max) * 100)}%` }}
                    />
                    <span className={["text-[11px]", today ? "font-bold" : "text-[var(--z-muted)]"].join(" ")}>
                      {/^\d{4}-/.test(d.day) ? (today ? "Today" : DAY_LABEL.format(new Date(`${d.day}T00:00:00Z`))) : ""}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[12px] text-[var(--z-muted)]">
              Counts active time on Zynon web — idle or background tabs aren&apos;t counted.
            </p>
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Daily limit" description="We'll remind you when you reach it. You can always keep going.">
        <div className="flex flex-wrap gap-2">
          {LIMITS.map((m) => {
            const on = (s?.dailyLimitMinutes ?? 0) === m;
            return (
              <button
                key={m}
                type="button"
                disabled={!s}
                aria-pressed={on}
                onClick={() => void patch({ dailyLimitMinutes: m || null }, m ? `Daily limit set to ${formatDuration(m * 60)}` : "Daily limit off")}
                className={[
                  "rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition",
                  on ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "border border-[var(--z-border)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
                ].join(" ")}
              >
                {m ? formatDuration(m * 60) : "Off"}
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection title="Breaks">
        <SettingsCard>
          <SettingsRowToggle
            title="Take a break reminders"
            description="A gentle nudge after every 20 minutes of continuous scrolling."
            control={
              <Toggle
                label="Take a break reminders"
                checked={Boolean(s?.takeABreakReminders)}
                disabled={!s}
                onChange={(v) => void patch({ takeABreakReminders: v })}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        title="Quiet mode"
        description="Push notifications pause while you're quiet. Everything still lands in your activity, and people you chat with see that you're in quiet mode."
      >
        <SettingsCard>
          <div className="z-quiet-card border-b border-[var(--z-border)] p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span
                className={[
                  "flex h-10 w-10 items-center justify-center rounded-full text-lg",
                  quiet?.active ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)]" : "bg-[var(--z-surface-soft)]",
                ].join(" ")}
                aria-hidden
              >
                <MoonIcon size={20} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">{quiet?.active ? "Quiet mode is on" : "Quiet mode is off"}</p>
                <p className="text-[13px] text-[var(--z-muted)]">
                  {quiet?.active && quiet.until
                    ? `${quiet.reason === "schedule" ? "Quiet hours" : "Until"} ${quiet.reason === "schedule" ? "until " : ""}${fmtUntil(quiet.until)}`
                    : "Pause push notifications for a while."}
                </p>
              </div>
              {quiet?.active && quiet.reason === "manual" ? (
                <button
                  type="button"
                  onClick={() => void patch({ quietModeUntil: null }, "Quiet mode off")}
                  className="rounded-full bg-[var(--z-surface-soft)] px-3 py-1.5 text-[13px] font-semibold"
                >
                  {t("Turn off")}
                </button>
              ) : null}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ["1 hour", () => new Date(Date.now() + 3600_000).toISOString()],
                  ["8 hours", () => new Date(Date.now() + 8 * 3600_000).toISOString()],
                  ["Until 8 AM", nextMorning],
                  ["24 hours", () => new Date(Date.now() + 24 * 3600_000).toISOString()],
                ] as const
              ).map(([label, until]) => (
                <button
                  key={label}
                  type="button"
                  disabled={!s}
                  onClick={() => {
                    const iso = until();
                    void patch({ quietModeUntil: iso }, `Quiet until ${fmtUntil(iso)}`);
                  }}
                  className="rounded-xl border border-[var(--z-border)] py-2.5 text-[13px] font-semibold transition hover:bg-[var(--z-surface-soft)]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <SettingsRowToggle
            title="Quiet hours"
            description="Go quiet automatically every night (India time)."
            control={
              <Toggle
                label="Quiet hours"
                checked={scheduleOn}
                disabled={!s}
                onChange={(v) =>
                  void patch(
                    v ? { quietScheduleStart: 23 * 60, quietScheduleEnd: 7 * 60 } : { quietScheduleStart: null, quietScheduleEnd: null },
                    v ? "Quiet hours on" : "Quiet hours off",
                  )
                }
              />
            }
          />
          {scheduleOn ? (
            <div className="flex items-center gap-3 border-b border-[var(--z-border)] px-4 pb-4 sm:px-5">
              <label className="flex flex-1 flex-col gap-1 text-[12px] font-semibold text-[var(--z-muted)]">
                {t("From")}
                <input
                  type="time"
                  value={toHHMM(s!.quietScheduleStart!)}
                  onChange={(e) => void patch({ quietScheduleStart: fromHHMM(e.target.value), quietScheduleEnd: s!.quietScheduleEnd })}
                  className="h-10 rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm text-[var(--z-text)]"
                />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-[12px] font-semibold text-[var(--z-muted)]">
                {t("To")}
                <input
                  type="time"
                  value={toHHMM(s!.quietScheduleEnd!)}
                  onChange={(e) => void patch({ quietScheduleStart: s!.quietScheduleStart, quietScheduleEnd: fromHHMM(e.target.value) })}
                  className="h-10 rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm text-[var(--z-text)]"
                />
              </label>
            </div>
          ) : null}
          <form
            className="p-4 sm:p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void patch({ quietStatusText: status.trim() || null }, "Status saved");
            }}
          >
            <label htmlFor="quiet-status" className="text-[15px] font-semibold">
              {t("Quiet status")}
            </label>
            <p className="mt-1 text-sm text-[var(--z-muted)]">Shown to people you chat with while you&apos;re quiet.</p>
            <div className="mt-2 flex gap-2">
              <input
                id="quiet-status"
                value={status}
                onChange={(e) => setStatus(e.target.value.slice(0, 80))}
                placeholder="Studying — back after exams"
                className="h-10 flex-1 rounded-lg border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm"
              />
              <button
                type="submit"
                disabled={!s || status.trim() === (s.quietStatusText ?? "")}
                className="rounded-lg bg-[var(--z-accent)] px-4 text-[13px] font-semibold text-[var(--z-ink-fg)] disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </form>
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}
