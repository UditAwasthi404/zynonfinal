"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { SettingsPage, SettingsCard } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";

export default function InsightsPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Awaited<
    ReturnType<typeof api.getInsights>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .getInsights(days)
      .then(setData)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Failed to load"),
      );
  }, [days]);

  return (
    <SettingsPage
      title="Insights"
      description="Reach and engagement for your posts (honest aggregates)."
    >
      <div className="mb-4 flex gap-1.5">
        {[7, 30, 90].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDays(d)}
            className={[
              "rounded-full px-3 py-1.5 text-xs font-semibold",
              days === d
                ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                : "border border-[var(--z-border)] text-[var(--z-muted)]",
            ].join(" ")}
          >
            {d}d
          </button>
        ))}
      </div>
      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
      <SettingsCard>
        {!data ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
            Loading…
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
            {(
              [
                ["Posts", data.postsPublished],
                ["Reels", data.reelsPublished],
                ["Likes", data.likes],
                ["Comments", data.comments],
                ["Saves", data.saves],
                ["New followers", data.newFollowers],
                ["Profile visits ≈", data.profileVisitsApprox],
                ["Reach ≈", data.reachApprox],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[var(--z-muted)]">{label}</dt>
                <dd className="font-display text-xl font-bold tabular-nums">
                  {value.toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </SettingsCard>
      <Button
        variant="secondary"
        className="mt-4"
        onClick={() => void api.setProfessional(true).catch(() => undefined)}
      >
        Mark professional account
      </Button>
    </SettingsPage>
  );
}
