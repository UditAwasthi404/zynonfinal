"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type MyActivityPage } from "@/lib/api";
import type { UsageSummary } from "@/lib/types";
import { cld } from "@/lib/media-url";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/time-ago";
import {
  SettingsCard,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { formatDuration } from "@/components/wellbeing/usage-tracker";
import { Button } from "@/components/ui/button";

type Tab = "likes" | "comments";

export default function YourActivityPage() {
  const t = useT();
  const [tab, setTab] = useState<Tab>("likes");
  const [page, setPage] = useState<MyActivityPage | null>(null);
  const [items, setItems] = useState<MyActivityPage["items"]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [usage, setUsage] = useState<UsageSummary | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getUsage(7)
      .then((u) => alive && setUsage(u))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .myActivity(tab)
      .then((p) => {
        if (!alive) return;
        setPage(p);
        setItems(p.items);
        setLoading(false);
      })
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tab]);

  const loadMore = async () => {
    if (!page?.nextCursor) return;
    setMore(true);
    try {
      const p = await api.myActivity(tab, page.nextCursor);
      setPage(p);
      setItems((prev) => [...prev, ...p.items]);
    } finally {
      setMore(false);
    }
  };

  const counts = page?.counts;

  return (
    <SettingsPage
      title="Your activity"
      description="Review likes, comments, and recent actions"
    >
      <SettingsSection title="Overview">
        <SettingsCard>
          <div className="grid grid-cols-2 gap-px bg-[var(--z-border)] sm:grid-cols-4">
            {[
              [t("Time today"), usage ? formatDuration(usage.todaySeconds) : "—"],
              [t("Daily average"), usage ? formatDuration(usage.averageSeconds) : "—"],
              [t("Likes"), counts ? counts.likes.toLocaleString() : "—"],
              [t("Comments"), counts ? counts.comments.toLocaleString() : "—"],
            ].map(([k, v]) => (
              <div key={k} className="bg-[var(--z-surface)] px-4 py-3.5">
                <p className="text-xs text-[var(--z-muted)]">{k}</p>
                <p className="mt-1 text-lg font-semibold text-[var(--z-text)]">{v}</p>
              </div>
            ))}
          </div>
          <SettingsLinkRow
            href="/settings/time-management"
            title="Time management"
            description="Daily limits and reminders"
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Interactions">
        <div className="mb-3 flex gap-2" role="tablist">
          {(["likes", "comments"] as Tab[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => {
                if (k === tab) return;
                setLoading(true);
                setItems([]);
                setTab(k);
              }}
              className={[
                "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                tab === k
                  ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                  : "bg-[var(--z-surface-soft)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
              ].join(" ")}
            >
              {k === "likes" ? t("Likes") : t("Comments")}
            </button>
          ))}
        </div>
        <SettingsCard>
          {loading ? (
            <p className="px-4 py-6 text-sm text-[var(--z-muted)]">{t("Loading…")}</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-[var(--z-muted)]">
              {tab === "likes"
                ? t("Posts you like will show up here.")
                : t("Comments you write will show up here.")}
            </p>
          ) : (
            <ul data-testid="activity-list">
              {items.map((it) => (
                <li key={it.id} className="border-b border-[var(--z-border)] last:border-b-0">
                  <Link
                    href={`/p/${it.post.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--z-hover)]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-[var(--z-text)]">
                        {it.kind === "like"
                          ? t("You liked @{u}’s post", { u: it.post.user.username })
                          : t("You commented on @{u}’s post", { u: it.post.user.username })}
                      </p>
                      {it.text ? (
                        <p className="mt-0.5 line-clamp-2 text-sm text-[var(--z-muted)]">“{it.text}”</p>
                      ) : null}
                      <p className="mt-0.5 text-xs text-[var(--z-muted)]">{timeAgo(it.createdAt, t)}</p>
                    </div>
                    {it.post.mediaType === "VIDEO" ? (
                      <video
                        src={it.post.imageUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={cld(it.post.imageUrl, { w: 120 })}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-lg object-cover"
                      />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SettingsCard>
        {page?.nextCursor ? (
          <div className="mt-3 flex justify-center">
            <Button variant="secondary" onClick={() => void loadMore()} disabled={more}>
              {more ? t("Loading…") : t("Load more")}
            </Button>
          </div>
        ) : null}
      </SettingsSection>

      <SettingsSection title="Your content">
        <SettingsCard>
          <SettingsLinkRow href="/settings/saved" title="Saved" description="Posts you’ve bookmarked" />
          <SettingsLinkRow href="/settings/archive" title="Archive" description="Posts you’ve archived from your profile" />
          <SettingsLinkRow href="/drafts" title="Drafts" description="Your unfinished post" />
          <SettingsLinkRow
            href="/settings/archiving-and-downloading"
            title="Download your information"
            description="Get a copy of what you’ve shared"
          />
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}
