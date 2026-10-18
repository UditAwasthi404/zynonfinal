"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { toast } from "@/components/ui/toaster";

const TICK_MS = 15_000;
const FLUSH_EVERY_S = 60;
const IDLE_AFTER_MS = 3 * 60_000;
const BREAK_EVERY_S = 20 * 60;
const SNOOZE_KEY = "z-limit-snooze";
export const SETTINGS_EVENT = "z-wellbeing-settings";

export function formatDuration(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60);
  if (m < 1) return "<1m";
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${m}m`;
}

/**
 * Counts foreground, non-idle time on web, syncs it to /settings/usage and
 * shows the daily-limit screen + optional take-a-break nudges. Honest by
 * design: idle/hidden tabs don't count.
 */
export function UsageTracker() {
  const { user } = useAuth();
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const [limitHit, setLimitHit] = useState<{ today: number; limit: number } | null>(null);
  const cfg = useRef<{ limit: number | null; breaks: boolean }>({ limit: null, breaks: false });

  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    let pending = 0;
    let session = 0;
    let lastActive = Date.now();
    let hiddenAt: number | null = null;

    const loadCfg = () =>
      api
        .getSettings()
        .then((s) => {
          if (!alive) return;
          cfg.current = { limit: s.dailyLimitMinutes ?? null, breaks: Boolean(s.takeABreakReminders) };
        })
        .catch(() => undefined);
    void loadCfg();

    const checkLimit = (today: number, limitMin: number | null) => {
      if (!limitMin || today < limitMin * 60) return;
      const snooze = Number(localStorage.getItem(SNOOZE_KEY) || 0);
      if (Date.now() < snooze) return;
      setLimitHit({ today, limit: limitMin });
    };

    const flush = () => {
      if (pending < 1) return;
      const secs = Math.min(120, Math.round(pending));
      pending = 0;
      api
        .pingUsage(secs)
        .then((r) => {
          if (!alive) return;
          cfg.current.limit = r.dailyLimitMinutes;
          checkLimit(r.todaySeconds, r.dailyLimitMinutes);
        })
        .catch(() => undefined);
    };

    const markActive = () => {
      lastActive = Date.now();
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        flush();
      } else {
        // Away 5+ minutes = a fresh session for break reminders.
        if (hiddenAt && Date.now() - hiddenAt > 5 * 60_000) session = 0;
        hiddenAt = null;
        markActive();
      }
    };

    const tick = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const playing = Array.from(document.querySelectorAll("video")).some((v) => !v.paused);
      if (!playing && Date.now() - lastActive > IDLE_AFTER_MS) return;
      const s = TICK_MS / 1000;
      pending += s;
      session += s;
      if (pending >= FLUSH_EVERY_S) flush();
      if (cfg.current.breaks && session > 0 && session % BREAK_EVERY_S < s) {
        toast.success(`You've been on Zynon for ${Math.round(session / 60)} minutes. Time for a break?`, {
          duration: 10_000,
          action: { label: "Take a break", onClick: () => routerRef.current.push("/settings/time-management") },
        });
      }
    }, TICK_MS);

    const evs = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of evs) window.addEventListener(e, markActive, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener(SETTINGS_EVENT, loadCfg);
    return () => {
      alive = false;
      flush();
      window.clearInterval(tick);
      for (const e of evs) window.removeEventListener(e, markActive);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener(SETTINGS_EVENT, loadCfg);
    };
  }, [user?.id]);

  if (!limitHit) return null;

  const snooze = (ms: number) => {
    localStorage.setItem(SNOOZE_KEY, String(Date.now() + ms));
    setLimitHit(null);
  };
  const endOfDay = () => {
    // Midnight IST
    const now = Date.now();
    const ist = now + 330 * 60_000;
    const next = Math.ceil((ist + 1) / 86_400_000) * 86_400_000 - 330 * 60_000;
    return next - now;
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="z-limit-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-6 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-3xl bg-[var(--z-surface)] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-2xl" aria-hidden>
          ⏳
        </div>
        <h2 id="z-limit-title" className="text-lg font-bold">
          You&apos;ve reached your daily limit
        </h2>
        <p className="mt-2 text-[14px] text-[var(--z-muted)]">
          You&apos;ve spent {formatDuration(limitHit.today)} on Zynon today. Your limit is {formatDuration(limitHit.limit * 60)}.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => snooze(endOfDay())}
            className="rounded-xl bg-[var(--z-accent)] py-3 text-[14px] font-semibold text-[var(--z-ink-fg)]"
          >
            Done for today
          </button>
          <button
            type="button"
            onClick={() => snooze(15 * 60_000)}
            className="rounded-xl bg-[var(--z-surface-soft)] py-3 text-[14px] font-semibold"
          >
            Remind me in 15 minutes
          </button>
          <Link
            href="/settings/time-management"
            onClick={() => snooze(15 * 60_000)}
            className="py-2 text-[13px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
          >
            Change limit
          </Link>
        </div>
      </div>
    </div>
  );
}
