"use client";

import { Suspense, useEffect, useRef, useState } from "react";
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
import { LoadingScreen } from "@/components/ui/loading-screen";
import { FeedPostCard } from "./feed-post-card";
import { FollowSuggestions } from "./follow-suggestions";

const FEED_MODES: { id: FeedMode; label: string }[] = [
  { id: "FOLLOWING", label: "Following" },
  { id: "FAVORITES", label: "Favorites" },
  { id: "LATEST", label: "Latest" },
  { id: "SUGGESTED", label: "Suggested" },
];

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

function LegacyPostRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  useEffect(() => {
    const legacyPost = searchParams.get("post");
    if (legacyPost) router.replace(postPath(legacyPost));
  }, [searchParams, router]);
  return null;
}

export function HomeFeed() {
  const router = useRouter();
  const client = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [mode, setMode] = useState<FeedMode>("FOLLOWING");
  const [modeReady, setModeReady] = useState(false);
  const enabled = Boolean(user) && !authLoading && modeReady;
  useDeltaSync(Boolean(user) && !authLoading);

  useEffect(() => {
    if (!user) return;
    void api
      .getSettings()
      .then((s) => {
        if (s.feedMode) setMode(s.feedMode);
      })
      .catch(() => undefined)
      .finally(() => setModeReady(true));
  }, [user]);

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

  if (authLoading || !user || !modeReady) {
    return <LoadingScreen label="Opening Home…" />;
  }

  const errMsg =
    error instanceof Error ? error.message : error ? "Failed to load feed" : null;

  return (
    <AppShell onCreate={() => setNewPostOpen(true)}>
      <Suspense fallback={null}>
        <LegacyPostRedirect />
      </Suspense>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <p className="z-glyph mb-1.5">Home</p>
            <h1 className="z-page-title">Feed</h1>
            <p className="z-page-sub">Choose what you see</p>
          </div>
          <Button onClick={() => setNewPostOpen(true)}>New post</Button>
        </header>

        <div className="mb-4 flex flex-wrap gap-1.5">
          {FEED_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={[
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
                mode === m.id
                  ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                  : "border border-[var(--z-border)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
              ].join(" ")}
            >
              {m.label}
            </button>
          ))}
        </div>

        <StoriesTray />
        <NotesTray />
        <FollowSuggestions />

        {errMsg ? (
          <p className="mb-4 text-sm text-[var(--z-pulse)]">{errMsg}</p>
        ) : null}

        {isLoading ? (
          <div className="space-y-5" aria-busy="true" aria-label="Loading feed">
            {[0, 1, 2].map((i) => (
              <div key={i} className="z-moment !pl-0">
                <div className="flex items-center gap-3 px-5 py-4">
                  <div className="z-skeleton h-10 w-10 !rounded-full" />
                  <div className="flex-1 space-y-2">
                    <div className="z-skeleton h-3 w-28" />
                    <div className="z-skeleton h-2.5 w-20" />
                  </div>
                </div>
                <div className="z-skeleton mx-4 h-56" />
                <div className="space-y-2 px-5 py-4">
                  <div className="z-skeleton h-3 w-3/4" />
                  <div className="z-skeleton h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            description="Follow people or share your first post."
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
                  Explore
                </Button>
              </>
            }
          />
        ) : (
          <div className="flex flex-col gap-6">
            {items.map((post, index) => (
              <div
                key={post.id}
                onMouseEnter={() => onPostPressIn(post)}
                onFocus={() => onPostPressIn(post)}
              >
                {index === Math.max(0, items.length - 3) ? (
                  <PrefetchSentinel
                    onVisible={() => onNearEnd(index)}
                  />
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
              </div>
            ))}
            {caughtUp && !hasNextPage ? (
              <div className="rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-5 py-6 text-center">
                <p className="font-display text-base font-semibold tracking-tight">
                  You’re all caught up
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
              <div className="flex justify-center pt-2">
                <Button
                  variant="secondary"
                  disabled={isFetchingNextPage}
                  onClick={() => onNearEnd(items.length)}
                >
                  {isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              </div>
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
