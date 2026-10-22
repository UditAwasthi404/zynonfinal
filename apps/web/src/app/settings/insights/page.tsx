"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { InsightsOverview } from "@/lib/types";
import { cld } from "@/lib/media-url";
import { useT } from "@/lib/i18n";
import { SettingsPage, SettingsCard } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { BookmarkIcon, CommentIcon, EyeIcon, HeartIcon } from "@/components/ui/icons";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 10_000) return `${Math.round(n / 1_000)}K`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return n.toLocaleString();
}

function hourLabel(h: number): string {
  const suffix = h < 12 ? "AM" : "PM";
  const v = h % 12 === 0 ? 12 : h % 12;
  return `${v} ${suffix}`;
}

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (prev === 0 && cur === 0) return <span className="text-[var(--z-muted)]">—</span>;
  if (prev === 0) return <span className="text-emerald-600 dark:text-emerald-400">new</span>;
  const pct = Math.round(((cur - prev) / prev) * 100);
  const up = pct >= 0;
  return (
    <span className={up ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}>
      {up ? "▲" : "▼"} {Math.abs(pct)}%
    </span>
  );
}

/** Responsive SVG line chart; series share one y-scale. */
function LineChart({
  labels,
  series,
  height = 140,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[]; fill?: boolean }[];
  height?: number;
}) {
  const W = 600;
  const H = height;
  const pad = { l: 6, r: 6, t: 10, b: 18 };
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const min = Math.min(0, ...series.flatMap((s) => s.values));
  const n = labels.length;
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - min) / (max - min || 1)) * (H - pad.t - pad.b);
  const tickEvery = Math.max(1, Math.ceil(n / 6));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" preserveAspectRatio="none">
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={pad.l} x2={W - pad.r} y1={pad.t + f * (H - pad.t - pad.b)} y2={pad.t + f * (H - pad.t - pad.b)} stroke="currentColor" strokeOpacity="0.08" />
      ))}
      {series.map((s) => {
        const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
        return (
          <g key={s.name}>
            {s.fill ? (
              <polygon points={`${x(0)},${y(min)} ${pts} ${x(n - 1)},${y(min)}`} fill={s.color} fillOpacity="0.14" />
            ) : null}
            <polyline points={pts} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
      {labels.map((l, i) =>
        i % tickEvery === 0 || i === n - 1 ? (
          <text key={l} x={x(i)} y={H - 4} fontSize="10" textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fill="currentColor" fillOpacity="0.5">
            {l.slice(5).replace("-", "/")}
          </text>
        ) : null,
      )}
    </svg>
  );
}

export default function InsightsPage() {
  const t = useT();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<InsightsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getInsightsOverview(days)
      .then((d) => {
        if (alive) {
          setData(d);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof ApiError ? err.message : "Failed to load");
      });
    return () => {
      alive = false;
    };
  }, [days]);

  const heatMax = useMemo(
    () => (data ? Math.max(1, ...data.bestTimes.heat.flat()) : 1),
    [data],
  );
  const loaded = data && data.days === days ? data : null;
  const best = loaded?.bestTimes.top[0];
  const followerDelta = loaded?.totals.newFollowers ?? 0;

  return (
    <SettingsPage
      title={t("Insights")}
      description={t("Views, reach, follower growth and your best time to post.")}
    >
      <div className="mb-4 flex gap-1.5">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            aria-pressed={days === d}
            className={[
              "rounded-full px-4 py-2 text-[13px] font-semibold transition-colors",
              days === d
                ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                : "bg-[var(--z-surface-soft)] text-[var(--z-muted)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
          >
            {t("{d} days", { d })}
          </button>
        ))}
      </div>
      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}

      {!loaded ? (
        <SettingsCard>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="z-skeleton h-[88px] rounded-[22px]" />
            ))}
          </div>
        </SettingsCard>
      ) : (
        <div className="space-y-4">
          {/* KPI cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                [t("Views"), loaded.totals.views, loaded.previous.views],
                [t("Accounts reached"), loaded.totals.reach, loaded.previous.reach],
                [t("Engagement"), loaded.totals.engagement, loaded.previous.engagement],
                [t("New followers"), loaded.totals.newFollowers, loaded.previous.newFollowers],
              ] as const
            ).map(([label, cur, prev]) => (
              <div key={label} className="rounded-[22px] border border-[var(--z-border)] bg-[var(--z-surface)] p-4 shadow-[var(--z-shadow-soft)]">
                <p className="text-xs text-[var(--z-muted)]">{label}</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">{compact(cur)}</p>
                <p className="mt-0.5 text-[11px] font-medium">
                  <Delta cur={cur} prev={prev} />{" "}
                  <span className="text-[var(--z-muted)]">{t("vs previous {d} days", { d: loaded.days })}</span>
                </p>
              </div>
            ))}
          </div>

          {/* Views + engagement chart */}
          <SettingsCard>
            <div className="p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{t("Views and engagement")}</h2>
                <div className="flex gap-3 text-[11px] text-[var(--z-muted)]">
                  <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#6366f1]" />{t("Views")}</span>
                  <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#f43f5e]" />{t("Engagement")}</span>
                </div>
              </div>
              <LineChart
                labels={loaded.daily.map((r) => r.day)}
                series={[
                  { name: "views", color: "#6366f1", values: loaded.daily.map((r) => r.views), fill: true },
                  { name: "engagement", color: "#f43f5e", values: loaded.daily.map((r) => r.engagement) },
                ]}
              />
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-5">
                {(
                  [
                    [t("Likes"), loaded.totals.likes],
                    [t("Comments"), loaded.totals.comments],
                    [t("Saves"), loaded.totals.saves],
                    [t("Posts"), loaded.postsPublished],
                    [t("Reels"), loaded.reelsPublished],
                  ] as const
                ).map(([l, v]) => (
                  <div key={l} className="rounded-[14px] bg-[var(--z-surface-soft)] px-2.5 py-2">
                    <p className="font-semibold tabular-nums">{compact(v)}</p>
                    <p className="text-[var(--z-muted)]">{l}</p>
                  </div>
                ))}
              </div>
            </div>
          </SettingsCard>

          {/* Follower growth */}
          <SettingsCard>
            <div className="p-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold">{t("Follower growth")}</h2>
                <p className="text-xs text-[var(--z-muted)]">
                  <b className="text-[var(--z-text)] tabular-nums">{compact(loaded.totals.followers)}</b> {t("followers")} ·{" "}
                  <span className="text-emerald-600 dark:text-emerald-400">+{compact(Math.max(0, followerDelta))}</span>
                </p>
              </div>
              <LineChart
                height={110}
                labels={loaded.followerSeries.map((r) => r.day)}
                series={[{ name: "followers", color: "#10b981", values: loaded.followerSeries.map((r) => r.total), fill: true }]}
              />
              <p className="mt-1 text-[11px] text-[var(--z-muted)]">{t("Counts current followers by the day they followed you.")}</p>
            </div>
          </SettingsCard>

          {/* Top posts */}
          <SettingsCard>
            <div className="p-4">
              <h2 className="mb-3 text-sm font-semibold">{t("Top posts")}</h2>
              {loaded.topPosts.length === 0 ? (
                <p className="py-4 text-center text-sm text-[var(--z-muted)]">{t("No activity on your posts in this period yet.")}</p>
              ) : (
                <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {loaded.topPosts.map((p, i) => {
                    const isVideo = p.mediaType === "VIDEO";
                    const src = cld(p.imageUrl, { w: 360, poster: isVideo });
                    const img = isVideo ? src.replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, ".jpg") : src;
                    return (
                      <li key={p.id}>
                        <Link href={`/p/${p.id}`} className="group block overflow-hidden rounded-[18px] bg-[var(--z-surface-soft)]">
                          <div className="relative aspect-square bg-[var(--z-surface-soft)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img} alt={p.caption ?? ""} loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                            <span className="absolute left-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-[11px] font-bold text-white">{i + 1}</span>
                            {p.isReel ? <span className="absolute right-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">{t("Reel")}</span> : null}
                          </div>
                          <div className="grid grid-cols-4 gap-0.5 px-2 py-1.5 text-center text-[10px] leading-tight text-[var(--z-muted)]">
                            <span className="inline-flex items-center justify-center gap-0.5" title={t("Views")}>
                              <EyeIcon size={11} aria-hidden />
                              {compact(p.views)}
                            </span>
                            <span className="inline-flex items-center justify-center gap-0.5" title={t("Likes")}>
                              <HeartIcon size={11} filled aria-hidden />
                              {compact(p.likes)}
                            </span>
                            <span className="inline-flex items-center justify-center gap-0.5" title={t("Comments")}>
                              <CommentIcon size={11} aria-hidden />
                              {compact(p.comments)}
                            </span>
                            <span className="inline-flex items-center justify-center gap-0.5" title={t("Saves")}>
                              <BookmarkIcon size={11} filled aria-hidden />
                              {compact(p.saves)}
                            </span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </SettingsCard>

          {/* Best time to post */}
          <SettingsCard>
            <div className="p-4">
              <h2 className="text-sm font-semibold">{t("Best time to post")}</h2>
              {best ? (
                <p className="mt-1 text-sm">
                  <span className="font-semibold text-[var(--z-accent,#2563eb)]">
                    {t(WEEKDAYS[best.weekday])} {hourLabel(best.hour)}–{hourLabel((best.hour + 1) % 24)} IST
                  </span>
                  {loaded.bestTimes.bestHour !== null ? (
                    <span className="text-[var(--z-muted)]"> · {t("most active hour overall")}: {hourLabel(loaded.bestTimes.bestHour)}</span>
                  ) : null}
                </p>
              ) : (
                <p className="mt-1 text-sm text-[var(--z-muted)]">{t("Not enough activity yet. Keep posting and check back.")}</p>
              )}
              <div className="mt-3 overflow-x-auto">
                <div className="min-w-[520px]">
                  <div className="grid grid-cols-[32px_repeat(24,minmax(0,1fr))] gap-[2px]">
                    <span />
                    {Array.from({ length: 24 }, (_, h) => (
                      <span key={h} className="text-center text-[9px] text-[var(--z-muted)]">{h % 3 === 0 ? h : ""}</span>
                    ))}
                    {loaded.bestTimes.heat.map((row, wd) => (
                      <div key={wd} className="contents">
                        <span className="pr-1 text-right text-[10px] leading-[14px] text-[var(--z-muted)]">{t(WEEKDAYS[wd])}</span>
                        {row.map((v, h) => {
                          const isBest = loaded.bestTimes.top.some((c) => c.weekday === wd && c.hour === h);
                          return (
                            <span
                              key={h}
                              title={`${WEEKDAYS[wd]} ${hourLabel(h)}: ${v}`}
                              className={`h-[14px] rounded-[3px] ${isBest ? "ring-2 ring-[var(--z-accent,#2563eb)]" : ""}`}
                              style={{
                                backgroundColor: v ? `rgba(99,102,241,${0.15 + 0.85 * (v / heatMax)})` : "var(--z-border)",
                                opacity: v ? 1 : 0.45,
                              }}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-[var(--z-muted)]">
                {t("Based on when people viewed, liked, commented on and saved your posts over the last 90 days (IST).")}
              </p>
            </div>
          </SettingsCard>

          {loaded.viewTrackingSince ? (
            <p className="text-[11px] text-[var(--z-muted)]">
              {t("Feed views are counted from {date}; reel views include all watches.", {
                date: new Date(loaded.viewTrackingSince).toLocaleDateString(),
              })}
            </p>
          ) : (
            <p className="text-[11px] text-[var(--z-muted)]">{t("Feed view counting has just started; reel views include all watches.")}</p>
          )}
        </div>
      )}

      <Button
        variant="secondary"
        className="mt-4"
        onClick={() => void api.setProfessional(true).catch(() => undefined)}
      >
        {t("Mark professional account")}
      </Button>
    </SettingsPage>
  );
}
