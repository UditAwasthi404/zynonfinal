"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { cld } from "@/lib/media-url";
import { postPath } from "@/lib/post-url";
import type { InsightsOverview } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { LazyNewStoryModal as NewStoryModal } from "@/components/lazy-modals";
import { renderRecapStory } from "@/lib/recap-story";

const DISMISS_KEY = "zynon.recap.dismissed";

function weekKey() {
  const d = new Date();
  const jan1 = new Date(d.getFullYear(), 0, 1);
  return `${d.getFullYear()}-${Math.ceil(((+d - +jan1) / 86400000 + jan1.getDay() + 1) / 7)}`;
}

function delta(now: number, prev: number) {
  if (!prev) return now ? "new" : null;
  const pct = Math.round(((now - prev) / prev) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}%`;
}

/**
 * "Your week" recap built from the 7-day insights overview: reach, likes,
 * new followers vs last week and the top post. Dismissible per week.
 */
export function WeeklyRecapCard() {
  const [data, setData] = useState<InsightsOverview | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden">("loading");
  const [storyFile, setStoryFile] = useState<File | null>(null);

  useEffect(() => {
    if (localStorage.getItem(DISMISS_KEY) === weekKey()) {
      setState("hidden");
      return;
    }
    void api
      .getInsightsOverview(7)
      .then((d) => {
        setData(d);
        setState(d.totals.reach || d.totals.likes || d.totals.newFollowers ? "ready" : "hidden");
      })
      .catch(() => setState("hidden"));
  }, []);

  if (state === "hidden") return null;
  if (state === "loading" || !data) return <Skeleton className="mb-6 h-[148px] rounded-[var(--z-radius-lg)]" />;

  const top = data.topPosts[0];
  const stats: [string, number, string | null][] = [
    ["Reach", data.totals.reach, delta(data.totals.reach, data.previous.reach)],
    ["Likes", data.totals.likes, null],
    ["New followers", data.totals.newFollowers, delta(data.totals.newFollowers, data.previous.newFollowers)],
  ];

  return (
    <section aria-label="Your week" className="relative mb-6 overflow-hidden rounded-[28px] border border-[var(--z-border)] bg-[var(--z-surface)] p-6 shadow-[var(--z-shadow-soft)] z-enter">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-[var(--z-accent-text)]">Your week</p>
          <h2 className="mt-0.5 text-[17px] font-semibold">Here’s how the last 7 days went</h2>
        </div>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, weekKey());
            setState("hidden");
          }}
          className="rounded-full px-3 py-1.5 text-[12px] font-medium text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
        >
          Dismiss
        </button>
      </div>
      <div className="mt-4 flex items-stretch gap-3">
        <dl className="grid flex-1 grid-cols-3 gap-2">
          {stats.map(([label, value, d]) => (
            <div key={label} className="rounded-[18px] bg-[var(--z-surface-soft)] px-3.5 py-3.5">
              <dt className="text-[11px] text-[var(--z-muted)]">{label}</dt>
              <dd className="mt-0.5 text-[20px] font-bold tabular-nums tracking-[-0.02em]">
                {value.toLocaleString()}
                {d ? <span className={["ml-1.5 text-[11px] font-semibold", d.startsWith("-") ? "text-[var(--z-muted)]" : "text-[var(--z-success)]"].join(" ")}>{d}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
        {top ? (
          <Link href={postPath(top.id)} className="z-press hidden w-[84px] shrink-0 overflow-hidden rounded-[var(--z-radius)] sm:block" aria-label="Your top post this week">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cld(top.imageUrl, { w: 200 }) ?? top.imageUrl} alt="" className="h-full w-full object-cover" />
          </Link>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/settings/insights" className="text-[13px] font-semibold text-[var(--z-text)] underline-offset-2 hover:underline">
          See full insights →
        </Link>
        <button
          type="button"
          onClick={() =>
            void renderRecapStory(stats.map(([label, value, d]) => ({ label, value, delta: d }))).then(setStoryFile)
          }
          className="z-press h-9 rounded-full bg-[var(--z-surface-soft)] px-4 text-[13px] font-semibold hover:bg-[var(--z-hover)]"
        >
          Share as story
        </button>
      </div>
      <NewStoryModal
        open={Boolean(storyFile)}
        initialFile={storyFile}
        onClose={() => setStoryFile(null)}
        onCreated={() => setStoryFile(null)}
      />
    </section>
  );
}
