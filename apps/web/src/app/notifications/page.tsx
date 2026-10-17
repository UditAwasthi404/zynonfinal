"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { NotificationItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";

function formatTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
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

function notificationCopy(n: NotificationItem) {
  const name = n.actor.fullName?.trim() || n.actor.username;
  switch (n.type) {
    case "LIKE":
      return `${name} liked your post`;
    case "COMMENT":
      return n.preview
        ? `${name} commented: ${n.preview}`
        : `${name} commented on your post`;
    case "FOLLOW":
      return `${name} started following you`;
    case "FOLLOW_REQUEST":
      return `${name} requested to follow you`;
    case "FOLLOW_ACCEPT":
      return `${name} accepted your follow request`;
    case "MESSAGE":
      return n.preview
        ? `${name} sent a message: ${n.preview}`
        : `${name} sent you a message`;
    default:
      return "New notification";
  }
}

function notificationHref(n: NotificationItem) {
  if (n.type === "FOLLOW_REQUEST") return "/settings/follow-requests";
  if (n.conversationId) return `/messages/${n.conversationId}`;
  if (n.postId) return `/p/${encodeURIComponent(n.postId)}`;
  if (n.actor.username) return `/${n.actor.username}`;
  return "/notifications";
}

export default function NotificationsPage() {
  const router = useRouter();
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
    return <LoadingScreen label="Opening Notifications…" />;
  }

  return (
    <AppShell>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <h1 className="z-page-title">Notifications</h1>
            <p className="z-page-sub">Likes, comments, and follows</p>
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
              Mark all read
            </Button>
          ) : null}
        </header>

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {loading ? (
          <p className="py-16 text-center text-sm text-[var(--z-muted)]">
            Loading…
          </p>
        ) : items.length === 0 ? (
          <EmptyState
            title="You’re all caught up"
            description="Likes, comments, and follows show up here. Chats stay under Messages."
            icon={
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9" />
              </svg>
            }
          />
        ) : (
          <ul className="overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]">
            {items.map((n) => (
              <li key={n.id}>
                <Link
                  href={notificationHref(n)}
                  className={[
                    "flex items-start gap-3 border-b border-[var(--z-border)] px-4 py-3.5 transition-colors last:border-b-0 hover:bg-[var(--z-hover)]",
                    n.readAt ? "bg-[var(--z-surface)]" : "bg-[var(--z-accent-soft)]/55",
                  ].join(" ")}
                >
                  <Avatar
                    src={n.actor.avatarUrl}
                    name={n.actor.fullName || n.actor.username}
                    size="sm"
                    className="!h-10 !w-10"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug text-[var(--z-text)]">
                      {notificationCopy(n)}
                    </p>
                    <p className="mt-1 text-xs text-[var(--z-muted)]">
                      {formatTime(n.createdAt)}
                    </p>
                  </div>
                  {!n.readAt ? (
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--z-accent)]" />
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}

        {cursor ? (
          <div className="mt-4 flex justify-center">
            <Button
              variant="secondary"
              disabled={loadingMore}
              onClick={() => void load(false)}
            >
              {loadingMore ? "Loading…" : "Load more"}
            </Button>
          </div>
        ) : null}
      </main>
    </AppShell>
  );
}
