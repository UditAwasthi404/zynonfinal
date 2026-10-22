"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { NotificationItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { QuietChip } from "@/components/wellbeing/quiet-chip";
import { useT } from "@/lib/i18n";

type TFn = ReturnType<typeof useT>;
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { NotificationRowSkeleton } from "@/components/ui/skeleton";
import { InfiniteSentinel } from "@/components/ui/infinite-sentinel";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { CollabInvites } from "@/components/notifications/collab-invites";
import {
  SpotlightCard,
} from "@/components/ui/animmaster/animmaster-effects";
import type { ReactNode } from "react";
import { WeeklyRecapCard } from "@/components/notifications/weekly-recap-card";
import { useContextMenu } from "@/components/ui/context-menu";
import {
  BlendIcon,
  GradCapIcon,
  HandsIcon,
  MegaphoneIcon,
} from "@/components/ui/icons";

function formatTime(iso: string, t: TFn) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t("Just now");
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function actorName(a: { fullName: string | null; username: string }) {
  return a.fullName?.trim() || a.username;
}

function likeNoun(target: "post" | "story" | "note" | undefined, t: TFn) {
  if (target === "story") return t("story");
  if (target === "note") return t("note");
  return t("post");
}

/** "A, B and 3 others liked your story" */
function likeCopy(n: NotificationItem, t: TFn) {
  const agg = n.aggregation;
  const noun = likeNoun(agg?.target, t);
  const actors = agg?.actors?.length ? agg.actors : [n.actor];
  const count = agg?.count ?? 1;
  const a = actorName(actors[0]!);
  const b = actors[1] ? actorName(actors[1]) : null;

  if (count <= 1 || !b) {
    return t("{name} liked your {noun}", { name: a, noun });
  }
  if (count === 2) {
    return t("{a} and {b} liked your {noun}", { a, b, noun });
  }
  const others = Math.max(1, count - 2);
  return t("{a}, {b} and {count} others liked your {noun}", {
    a,
    b,
    count: String(others),
    noun,
  });
}

function notificationCopy(n: NotificationItem, t: TFn) {
  const name = actorName(n.actor);
  const preview = n.preview ?? "";
  switch (n.type) {
    case "LIKE":
      return likeCopy(n, t);
    case "COMMENT":
      return n.preview
        ? t("{name} commented: {preview}", { name, preview })
        : t("{name} commented on your post", { name });
    case "FOLLOW": {
      const actors = n.aggregation?.actors ?? [n.actor];
      const count = n.aggregation?.count ?? 1;
      if (count <= 1 || actors.length < 2) return t("{name} started following you", { name });
      if (count === 2) {
        return t("{a} and {b} started following you", { a: actorName(actors[0]!), b: actorName(actors[1]!) });
      }
      return t("{a}, {b} and {count} others started following you", {
        a: actorName(actors[0]!),
        b: actorName(actors[1]!),
        count: String(count - 2),
      });
    }
    case "FOLLOW_REQUEST":
      return t("{name} requested to follow you", { name });
    case "FOLLOW_ACCEPT":
      return t("{name} accepted your follow request", { name });
    case "COLLAB_INVITE":
      return t("{name} invited you to collaborate on a post", { name });
    case "CHANNEL_POST":
      return n.preview
        ? t("{name} posted in their channel: {preview}", { name, preview })
        : t("{name} posted in their channel", { name });
    case "COMMUNITY_POST":
      return n.preview
        ? t("{name} posted in {preview}", { name, preview })
        : t("{name} posted in your campus", { name });
    case "BLEND_INVITE":
      return t("{name} invited you to a Blend — a feed you share", { name });
    case "MESSAGE":
      return n.preview
        ? t("{name} sent a message: {preview}", { name, preview })
        : t("{name} sent you a message", { name });
    default:
      return t("New notification");
  }
}

const TYPE_BADGE: Partial<Record<NotificationItem["type"], ReactNode>> = {
  COLLAB_INVITE: <HandsIcon size={11} />,
  CHANNEL_POST: <MegaphoneIcon size={11} />,
  COMMUNITY_POST: <GradCapIcon size={11} />,
  BLEND_INVITE: <BlendIcon size={11} />,
};

function notificationHref(n: NotificationItem) {
  if (n.link?.startsWith("/p/")) return n.link;
  if (n.link?.startsWith("/story/")) return "/"; // open stories from home tray
  if (n.link?.startsWith("/note/")) return "/notes";
  if (n.link && n.link.startsWith("/")) return n.link;
  if (n.type === "FOLLOW_REQUEST") return "/settings/follow-requests";
  if (n.conversationId) return `/messages/${n.conversationId}`;
  if (n.postId) return `/p/${encodeURIComponent(n.postId)}`;
  if (n.actor.username) return `/${n.actor.username}`;
  return "/notifications";
}

export default function NotificationsPage() {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  useEffect(() => setHidden(readHidden()), []);
  const hide = useCallback((id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify([...next].slice(-500)));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);
  const router = useRouter();
  const t = useT();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (reset = false) => {
    if (reset) {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }
    try {
      const page = await api.listNotifications({
        cursor: reset ? undefined : (cursorRef.current ?? undefined),
        limit: 30,
      });
      setItems((prev) => (reset ? page.items : [...prev, ...page.items]));
      cursorRef.current = page.nextCursor;
      setCursor(page.nextCursor);
      if (reset) {
        void api.markNotificationsRead().catch(() => undefined);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load notifications",
      );
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/notifications");
      return;
    }
    void load(true);
  }, [authLoading, user, router, load]);

  if (authLoading || !user) {
    return <LoadingScreen label={t("Opening Notifications…")} />;
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <h1 className="z-page-title">
              {t("Notifications")}
            </h1>
            <p className="z-page-sub">{t("Likes, comments, follows and invites")}</p>
          </div>
          {items.some((n) => !n.readAt) ? (
            <Button
              variant="ghost"
              onClick={() => {
                void api.markNotificationsRead().then(() => {
                  setItems((prev) =>
                    prev.map((n) =>
                      n.readAt ? n : { ...n, readAt: new Date().toISOString() },
                    ),
                  );
                });
              }}
            >
              {t("Mark all read")}
            </Button>
          ) : null}
        </header>
        <WeeklyRecapCard />

        <QuietChip />
        <CollabInvites />

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {loading ? (
          <NotificationRowSkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            title={t("You’re all caught up")}
            description={t("Likes, comments, and follows show up here. Chats stay under Messages.")}
            icon={<EmptyIcon name="bell" />}
            action={
              <Button variant="secondary" onClick={() => router.push("/search")}>
                {t("Find people to follow")}
              </Button>
            }
          />
        ) : (
          <div className="space-y-5">
            {groupByAge(collapseFollows(items)).map((section) => (
              <section key={section.label} aria-label={t(section.label)}>
                <h2 className="mb-2.5 px-1 text-[13px] font-semibold text-[var(--z-muted)]">
                  {t(section.label)}
                </h2>
                <SpotlightCard className="overflow-hidden rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] p-1.5 shadow-[var(--z-shadow-soft)]">
                  <ul>
                  {section.items
                    .filter((n) => !hidden.has(n.id))
                    .map((n) => (
                      <NotificationRow key={n.id} n={n} onHide={hide} />
                    ))}
                  </ul>
                </SpotlightCard>
              </section>
            ))}
          </div>
        )}

        <InfiniteSentinel
          enabled={Boolean(cursor) && !loading && !error}
          busy={loadingMore}
          onMore={() => void load(false)}
        />
      </main>
    </AppShell>
  );
}

/** Instagram-style buckets: Today, Yesterday, This week, This month, Earlier. */
/**
 * Coalesce follow notifications that land in the same age bucket into one
 * row ("A, B and 3 others started following you"), de-duplicating people
 * who unfollowed and followed again. Unread if any member is unread.
 */
function collapseFollows(list: NotificationItem[]): NotificationItem[] {
  const out: NotificationItem[] = [];
  const lead = new Map<string, NotificationItem>();
  for (const n of list) {
    if (n.type !== "FOLLOW") {
      out.push(n);
      continue;
    }
    const bucket = ageBucket(n.createdAt);
    const head = lead.get(bucket);
    if (!head) {
      const copy: NotificationItem = {
        ...n,
        aggregation: { target: "post", count: 1, actors: [n.actor], othersCount: 0 },
      };
      lead.set(bucket, copy);
      out.push(copy);
      continue;
    }
    const agg = head.aggregation!;
    if (!agg.actors.some((a) => a.username === n.actor.username)) {
      agg.actors.push(n.actor);
      agg.count += 1;
      agg.othersCount = Math.max(0, agg.count - 2);
    }
    if (!n.readAt) head.readAt = null;
  }
  return out;
}

/** Same buckets as groupByAge so a merged row never spans two sections. */
function ageBucket(iso: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const t0 = start.getTime();
  const day = 86_400_000;
  const t = new Date(iso).getTime();
  return t >= t0 ? "today" : t >= t0 - day ? "yesterday" : t >= t0 - 7 * day ? "week" : t >= t0 - 30 * day ? "month" : "older";
}

function groupByAge(list: NotificationItem[]) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const t0 = startOfToday.getTime();
  const order = ["Today", "Yesterday", "This week", "This month", "Earlier"];
  const buckets = new Map<string, NotificationItem[]>();
  for (const n of list) {
    const t = new Date(n.createdAt).getTime();
    const label =
      t >= t0
        ? "Today"
        : t >= t0 - day
          ? "Yesterday"
          : t >= t0 - 7 * day
            ? "This week"
            : t >= t0 - 30 * day
              ? "This month"
              : "Earlier";
    const arr = buckets.get(label) ?? [];
    arr.push(n);
    buckets.set(label, arr);
  }
  return order
    .filter((label) => buckets.has(label))
    .map((label) => ({ label, items: buckets.get(label)! }));
}

const HIDDEN_KEY = "zynon.hiddenNotifications";

function readHidden(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/** One notification with a right-click / long-press menu. */
function NotificationRow({ n, onHide }: { n: NotificationItem; onHide: (id: string) => void }) {
  const t = useT();
  const router = useRouter();
  const menu = useContextMenu(() => [
    { label: t("Open"), onSelect: () => router.push(notificationHref(n)) },
    { label: t("View @{u}", { u: n.actor.username }), onSelect: () => router.push(`/${n.actor.username}`) },
    "separator",
    { label: t("Hide this notification"), danger: true, onSelect: () => onHide(n.id) },
  ]);
  return (
    <li>
      {menu.element}
                      <Link
                        {...menu.bind}
                        href={notificationHref(n)}
                        className={[
                          "flex items-start gap-3.5 rounded-[18px] px-3.5 py-3.5 transition-colors hover:bg-[var(--z-hover)]",
                          n.readAt ? "" : "bg-[var(--z-accent-soft)]/50",
                        ].join(" ")}
                      >
                        <span className="relative shrink-0">
                          {n.type === "LIKE" &&
                          (n.aggregation?.actors?.length ?? 0) > 1 ? (
                            <span className="relative block h-10 w-[52px]">
                              <Avatar
                                src={n.aggregation!.actors[0]!.avatarUrl}
                                name={actorName(n.aggregation!.actors[0]!)}
                                size="sm"
                                className="!absolute left-0 top-0 !h-9 !w-9 ring-2 ring-[var(--z-surface)]"
                              />
                              <Avatar
                                src={n.aggregation!.actors[1]!.avatarUrl}
                                name={actorName(n.aggregation!.actors[1]!)}
                                size="sm"
                                className="!absolute left-3.5 top-1 !h-9 !w-9 ring-2 ring-[var(--z-surface)]"
                              />
                            </span>
                          ) : (
                            <Avatar
                              src={n.actor.avatarUrl}
                              name={n.actor.fullName || n.actor.username}
                              size="sm"
                              className="!h-10 !w-10"
                            />
                          )}
                          {TYPE_BADGE[n.type] ? (
                            <span
                              aria-hidden
                              className="z-notif-badge absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[var(--z-surface)] bg-[var(--z-surface-soft)] text-[10px]"
                            >
                              {TYPE_BADGE[n.type]}
                            </span>
                          ) : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug text-[var(--z-text)]">
                            {notificationCopy(n, t)}
                          </p>
                          <p className="mt-1 text-xs text-[var(--z-muted)]">
                            {formatTime(n.createdAt, t)}
                          </p>
                        </div>
                        {!n.readAt ? (
                          <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--z-accent)]" />
                        ) : null}
                      </Link>
    </li>
  );
}
