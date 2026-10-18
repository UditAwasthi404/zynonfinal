"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import { api } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import type { FeedMode, FeedPage } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { useDeltaSync } from "@/hooks/use-delta-sync";
import { useHomeFeed } from "@/hooks/use-home-feed";
import { patchPostInFeeds } from "@/lib/feed-cache";
import { AppShell } from "@/components/layout/app-shell";
import { NewPostModal } from "@/components/profile/new-post-modal";
import { NotesTray } from "@/components/notes/notes-tray";
import { StoriesTray } from "@/components/stories/stories-tray";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { PostSkeleton } from "@/components/ui/skeleton";
import { FeedPostCard } from "./feed-post-card";
import { FollowSuggestions } from "./follow-suggestions";

const FEED_MODES: { id: FeedMode; label: string }[] = [
  { id: "FOLLOWING", label: "Following" },
  { id: "FAVORITES", label: "Favorites" },
  { id: "LATEST", label: "Latest" },
  { id: "SUGGESTED", label: "Suggested" },
];

const FEED_MODE_KEY = "zynon.feedMode";

function PrefetchSentinel({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onVisible();
      },
      { rootMargin: "240px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [onVisible]);
  return <div ref={ref} className="h-px w-full" aria-hidden />;
}

function InfiniteSentinel({
  onVisible,
  disabled,
}: {
  onVisible: () => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (disabled) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onVisible();
      },
      { rootMargin: "320px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [onVisible, disabled]);
  return <div ref={ref} className="h-8 w-full" aria-hidden />;
}

function LegacyPostRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  useEffect(() => {
    const legacyPost = searchParams.get("post");
    if (legacyPost) router.replace(postPath(legacyPost));
  }, [searchParams, router]);
  return null;
}

function readCachedFeedMode(): FeedMode | null {
  try {
    const v = localStorage.getItem(FEED_MODE_KEY);
    if (
      v === "FOLLOWING" ||
      v === "FAVORITES" ||
      v === "LATEST" ||
      v === "SUGGESTED"
    ) {
      return v;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function HomeFeed() {
  const router = useRouter();
  const client = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [mode, setMode] = useState<FeedMode>(() => {
    if (typeof window === "undefined") return "SUGGESTED";
    return readCachedFeedMode() ?? "SUGGESTED";
  });
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [notifUnread, setNotifUnread] = useState(0);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const enabled = Boolean(user) && !authLoading;
  useDeltaSync(Boolean(user) && !authLoading);

  useEffect(() => {
    if (!user) return;
    // Reconcile with server settings without blocking first paint
    void api
      .getSettings()
      .then((s) => {
        const cached = readCachedFeedMode();
        if (cached) {
          setMode(cached);
          return;
        }
        if (s.feedMode) setMode(s.feedMode);
        else setMode(s.feedMode ?? "SUGGESTED");
      })
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void api
      .notificationsUnreadCount()
      .then((r) => setNotifUnread(r.count))
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(FEED_MODE_KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  useEffect(() => {
    if (!modeMenuOpen) return;
    function onDoc(e: MouseEvent) {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [modeMenuOpen]);

  const {
    items,
    caughtUp,
    error,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    onNearEnd,
    onPostPressIn,
  } = useHomeFeed(enabled, mode);

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login");
  }, [authLoading, user, router]);

  if (authLoading || !user) {
    return (
      <div className="mx-auto max-w-[calc(var(--z-content)+var(--z-pad)*2)] space-y-5 px-[var(--z-pad)] py-6">
        <PostSkeleton />
        <PostSkeleton />
        <PostSkeleton />
      </div>
    );
  }

  const errMsg =
    error instanceof Error ? error.message : error ? "Failed to load feed" : null;
  const modeLabel =
    FEED_MODES.find((m) => m.id === mode)?.label ?? "Suggested";

  return (
    <AppShell onCreate={() => setNewPostOpen(true)}>
      <Suspense fallback={null}>
        <LegacyPostRedirect />
      </Suspense>
      <main className="z-main z-enter !pt-0 sm:!pt-2">
        <header className="sticky top-0 z-20 -mx-[var(--z-pad)] mb-3 flex h-12 items-center gap-2 border-b border-[var(--z-border)]/80 bg-[var(--z-bg)]/90 px-[var(--z-pad)] backdrop-blur-md">
          <div className="relative min-w-0 flex-1" ref={modeMenuRef}>
            <button
              type="button"
              onClick={() => setModeMenuOpen((v) => !v)}
              className="inline-flex max-w-full items-center gap-1 rounded-full py-1 pr-2 text-left transition-colors hover:bg-[var(--z-hover)]"
              aria-expanded={modeMenuOpen}
              aria-haspopup="listbox"
              aria-label={`Feed mode: ${modeLabel}`}
            >
              <span className="font-display text-xl font-bold tracking-[-0.035em]">
                Zynon
              </span>
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0 text-[var(--z-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {modeMenuOpen ? (
              <ul
                role="listbox"
                className="absolute left-0 top-full z-30 mt-1 w-44 overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] py-1 shadow-[var(--z-shadow)]"
              >
                {FEED_MODES.map((m) => (
                  <li key={m.id} role="option" aria-selected={mode === m.id}>
                    <button
                      type="button"
                      className={[
                        "flex w-full px-3.5 py-2.5 text-left text-sm font-medium",
                        mode === m.id
                          ? "bg-[var(--z-accent-soft)] text-[var(--z-accent)]"
                          : "hover:bg-[var(--z-hover)]",
                      ].join(" ")}
                      onClick={() => {
                        setMode(m.id);
                        setModeMenuOpen(false);
                      }}
                    >
                      {m.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <IconButton
            aria-label="Search"
            onClick={() => router.push("/search")}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="11" cy="11" r="6.5" />
              <path strokeLinecap="round" d="m16 16 4 4" />
            </svg>
          </IconButton>
          <IconButton
            aria-label={
              notifUnread > 0
                ? `Notifications, ${notifUnread} unread`
                : "Notifications"
            }
            onClick={() => router.push("/notifications")}
            className="relative"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
              />
            </svg>
            {notifUnread > 0 ? (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[var(--z-accent)] ring-2 ring-[var(--z-bg)]" />
            ) : null}
          </IconButton>
        </header>

        <div className="mb-4">
          <StoriesTray />
          <NotesTray compact />
        </div>

        {errMsg ? (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-[var(--z-radius)] border border-[var(--z-danger)]/25 bg-[var(--z-danger-soft)] px-3 py-2.5 text-sm text-[var(--z-danger)]">
            <span>Couldn&apos;t refresh. {errMsg}</span>
            <button
              type="button"
              className="shrink-0 font-semibold underline"
              onClick={() => router.refresh()}
            >
              Retry
            </button>
          </div>
        ) : null}

        {isLoading ? (
          <div className="space-y-5" aria-busy="true" aria-label="Loading feed">
            <PostSkeleton />
            <PostSkeleton />
            <PostSkeleton />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Your feed is quiet"
            description="Follow a few people to fill it."
            icon={
              <svg
                viewBox="0 0 24 24"
                className="h-7 w-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 12h3l2-6 3 12 2-6h6"
                />
              </svg>
            }
            action={
              <>
                <Button onClick={() => setNewPostOpen(true)}>New post</Button>
                <Button
                  variant="secondary"
                  onClick={() => router.push("/explore")}
                >
                  Find people
                </Button>
              </>
            }
          />
        ) : (
          <div className="flex flex-col gap-6">
            {mode === "SUGGESTED" ? (
              <div className="rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-3.5">
                <p className="text-sm font-semibold">
                  Follow 5 people to personalise this
                </p>
                <p className="mt-0.5 text-xs text-[var(--z-muted)]">
                  You&apos;re browsing Suggested until your network grows.
                </p>
                <Link
                  href="/search"
                  className="mt-2 inline-block text-sm font-semibold text-[var(--z-accent)]"
                >
                  Find people
                </Link>
              </div>
            ) : null}
            {items.map((post, index) => (
              <div
                key={post.id}
                onMouseEnter={() => onPostPressIn(post)}
                onFocus={() => onPostPressIn(post)}
              >
                {index === Math.max(0, items.length - 3) ? (
                  <PrefetchSentinel onVisible={() => onNearEnd(index)} />
                ) : null}
                <FeedPostCard
                  post={post}
                  onUpdated={(next) => {
                    patchPostInFeeds(client, next.id, next);
                  }}
                  onRemoved={(id) => {
                    client.setQueryData(
                      queryKeys.feed.home(mode),
                      (
                        data:
                          | { pages: FeedPage[]; pageParams: unknown[] }
                          | undefined,
                      ) => {
                        if (!data) return data;
                        return {
                          ...data,
                          pages: data.pages.map((page) => ({
                            ...page,
                            items: page.items.filter((p) => p.id !== id),
                          })),
                        };
                      },
                    );
                  }}
                />
                {index === 2 ? (
                  <div className="mt-6">
                    <FollowSuggestions />
                  </div>
                ) : null}
              </div>
            ))}
            {caughtUp && !hasNextPage ? (
              <div className="rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-5 py-6 text-center">
                <p className="font-display text-base font-semibold tracking-tight">
                  You&apos;re all caught up
                </p>
                <p className="mt-1 text-sm text-[var(--z-muted)]">
                  Try Suggested or Explore for more.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => setMode("SUGGESTED")}
                  >
                    Suggested
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => router.push("/explore")}
                  >
                    Explore
                  </Button>
                </div>
              </div>
            ) : null}
            {hasNextPage ? (
              <>
                <InfiniteSentinel
                  disabled={isFetchingNextPage}
                  onVisible={() => onNearEnd(items.length)}
                />
                {isFetchingNextPage ? (
                  <div className="flex justify-center py-3" aria-busy="true">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--z-border)] border-t-[var(--z-accent)]" />
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        )}
      </main>

      <NewPostModal
        open={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        onQueued={() => setNewPostOpen(false)}
      />
    </AppShell>
  );
}
