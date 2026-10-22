"use client";

import { useT } from "@/lib/i18n";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import { api , friendlyError } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import type { FeedMode, FeedPage } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { useDeltaSync } from "@/hooks/use-delta-sync";
import { useHomeFeed } from "@/hooks/use-home-feed";
import { useNewPosts } from "@/hooks/use-new-posts";
import { usePrefersReducedMotion } from "@/lib/use-media-query";
import { patchPostInFeeds } from "@/lib/feed-cache";
import { AppShell } from "@/components/layout/app-shell";
import { openCreate } from "@/components/create/create-flow";
import { StoriesTray } from "@/components/stories/stories-tray";
import { HomeComposer } from "@/components/home/home-composer";
import { HomeFeedModes } from "@/components/home/home-feed-modes";
import { HomeNotes } from "@/components/home/home-notes";
import { HomeInstants } from "@/components/home/home-instants";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { FeedLoadingBlock } from "@/components/ui/skeleton";
import { ProgressBar, Spinner } from "@/components/ui/spinner";
import { FeedPostCard } from "./feed-post-card";
import { FollowSuggestions } from "./follow-suggestions";
import { PullToRefresh } from "./pull-to-refresh";
import { Link000, Link001, Link004 } from "@/components/ui/skiper-ui/skiper40";
import { HomeDailyPrompt } from "@/components/home/home-daily-prompt";
import {
  ScrollRevealItem,
  SpotlightCard,
  Tilt3DCard,
} from "@/components/ui/animmaster/animmaster-effects";

const FEED_MODE_KEY = "zynon.feedMode";

type FeedInfiniteData = { pages: FeedPage[]; pageParams: unknown[] };

function removePostFromFeed(
  data: FeedInfiniteData | undefined,
  id: string,
): FeedInfiniteData | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.filter((p) => p.id !== id),
    })),
  };
}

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
  return <div ref={ref} className="h-10 w-full" aria-hidden />;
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
  const t = useT();
  const client = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<FeedMode>(() => {
    if (typeof window === "undefined") return "FOLLOWING";
    return readCachedFeedMode() ?? "FOLLOWING";
  });
  const [refreshing, setRefreshing] = useState(false);
  const enabled = Boolean(user) && !authLoading;
  useDeltaSync(Boolean(user) && !authLoading);

  useEffect(() => {
    if (!user) return;
    void api
      .getSettings()
      .then((s) => {
        const cached = readCachedFeedMode();
        if (cached) setMode(cached);
        else if (s.feedMode) setMode(s.feedMode);
      })
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(FEED_MODE_KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  const {
    items,
    caughtUp,
    error,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    onNearEnd,
    onPostPressIn,
    refetch,
  } = useHomeFeed(enabled, mode);
  const reduceMotion = usePrefersReducedMotion();
  const loadedIds = useMemo(() => items.map((p) => p.id), [items]);
  const newPosts = useNewPosts(enabled, mode, loadedIds);

  function showNewPosts() {
    newPosts.apply();
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login");
  }, [authLoading, user, router]);

  async function softRefresh() {
    setRefreshing(true);
    newPosts.dismiss();
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }

  if (authLoading || !user) {
    return (
      <div className="mx-auto max-w-[640px] space-y-3 px-4 py-4">
        <ProgressBar />
        <FeedLoadingBlock />
      </div>
    );
  }

  const errMsg =
    error ? friendlyError(error, "Couldn't load your feed. Pull to refresh or try again.") : null;

  return (
    <AppShell>
      <Suspense fallback={null}>
        <LegacyPostRedirect />
      </Suspense>

      <div className="mx-auto grid w-full max-w-[1060px] grid-cols-1 gap-8 px-4 py-6 md:px-6 xl:grid-cols-[minmax(0,620px)_340px] xl:items-start xl:justify-center">
        <main className="relative mx-auto flex w-full max-w-[620px] flex-col gap-5">
          <PullToRefresh onRefresh={softRefresh} disabled={refreshing} />

          {newPosts.fresh.length > 0 ? (
            <div className="pointer-events-none sticky top-[calc(env(safe-area-inset-top)+64px)] z-30 -mb-5 flex h-0 justify-center lg:top-6">
              <button
                type="button"
                onClick={showNewPosts}
                className="z-new-posts-pill pointer-events-auto"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.6} aria-hidden>
                  <path d="M12 19V5M6 11l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="flex -space-x-1.5">
                  {Array.from(
                    new Map(
                      newPosts.fresh
                        .filter((p) => p.author)
                        .map((p) => [p.author!.id, p.author!]),
                    ).values(),
                  )
                    .slice(0, 3)
                    .map((a) => (
                      <Avatar
                        key={a.id}
                        src={a.avatarUrl}
                        name={a.username}
                        size="sm"
                        className="!h-5 !w-5 ring-2 ring-[var(--z-accent)]"
                      />
                    ))}
                </span>
                {t("New posts")}
              </button>
            </div>
          ) : null}
          {(refreshing || (isLoading && items.length === 0)) && (
            <ProgressBar />
          )}

          <div className="z-stories-glass z-enter">
            <StoriesTray />
          </div>

          <HomeInstants />

          <HomeNotes />
          <HomeDailyPrompt />

          <HomeComposer
            username={user.username}
            avatarUrl={user.avatarUrl}
            onOpen={() => openCreate("chooser")}
          />

          <HomeFeedModes mode={mode} onChange={setMode} />

          {errMsg ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--z-danger-soft)] px-4 py-3 text-sm text-[var(--z-danger)]">
              <span>{t("Couldn’t refresh")}</span>
              <button
                type="button"
                className="font-bold text-[var(--z-accent-text)]"
                onClick={() => void softRefresh()}
              >
                {t("Retry")}
              </button>
            </div>
          ) : null}

          {isLoading && items.length === 0 ? (
            <FeedLoadingBlock />
          ) : items.length === 0 ? (
            <EmptyState
              title={t("You're all caught up")}
              description={t("Follow people or switch feed mode to see more.")}
              icon={<EmptyIcon name="feed" />}
              action={
                <>
                  <Button onClick={() => router.push("/search")}>
                    {t("Find people")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setMode("SUGGESTED")}
                  >
                    {t("For you")}
                  </Button>
                </>
              }
            />
          ) : (
            <div className="flex flex-col gap-6 z-stagger">
              {items.map((post, index) => (
                <ScrollRevealItem
                  key={post.id}
                  delay={Math.min(index, 3) * 0.04}
                >
                  <div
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
                          (data: FeedInfiniteData | undefined) =>
                            removePostFromFeed(data, id),
                        );
                      }}
                    />
                  </div>
                </ScrollRevealItem>
              ))}

              {!hasNextPage && !isLoading ? (
                <div className="flex flex-col items-center gap-2 py-10 text-center z-fade">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[var(--z-text)] text-[var(--z-text)]">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                      <path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" />
                    </svg>
                  </div>
                  <p className="text-[18px] font-semibold">{t("You're all caught up")}</p>
                  <p className="max-w-xs text-[13px] text-[var(--z-muted)]">
                    {caughtUp || mode === "FOLLOWING"
                      ? t("You’ve seen all new posts from the past few days.")
                      : t("That’s everything in this feed for now.")}
                  </p>
                  <div className="mt-1 flex items-center gap-4">
                    {mode !== "SUGGESTED" ? (
                      <button
                        type="button"
                        className="text-[13px] font-semibold text-[var(--z-text)] underline-offset-2 hover:underline"
                        onClick={() => {
                          setMode("SUGGESTED");
                          window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
                        }}
                      >
                        {t("View suggested posts")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="text-[13px] font-semibold text-[var(--z-muted)] underline-offset-2 hover:text-[var(--z-text)] hover:underline"
                      onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" })}
                    >
                      {t("Back to top")}
                    </button>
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
                    <div className="flex justify-center py-5" aria-busy="true">
                      <Spinner />
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          )}
        </main>

        <aside className="hidden w-[340px] shrink-0 xl:block">
          <div className="sticky top-6 flex flex-col gap-5">
            <Tilt3DCard maxTilt={5}>
              <SpotlightCard className="p-4 shadow-[var(--z-shadow-soft)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Link href={`/${user.username}`} className="one-press shrink-0">
                      <Avatar
                        src={user.avatarUrl}
                        name={user.username}
                        size="md"
                        className="!h-12 !w-12 ring-2 ring-[var(--z-accent)]"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link000
                        href={`/${user.username}`}
                        className="truncate text-[14px] font-semibold"
                      >
                        {user.username}
                      </Link000>
                      <p className="truncate text-[12px] text-[var(--z-muted)]">
                        {user.fullName || t("Your profile")}
                      </p>
                    </div>
                  </div>
                  <Link004
                    href="/settings"
                    className="shrink-0 text-[12px] font-semibold text-[var(--z-accent-text)]"
                  >
                    {t("Switch")}
                  </Link004>
                </div>
                <div className="mt-3.5 grid grid-cols-3 gap-1.5 border-t border-[var(--z-border)] pt-3">
                  {[
                    { label: t("Profile"), href: `/${user.username}` },
                    { label: t("Saved"), href: "/settings/saved" },
                    { label: t("Insights"), href: "/settings/insights" },
                  ].map((shortcut) => (
                    <Link
                      key={shortcut.href}
                      href={shortcut.href}
                      className="flex items-center justify-center rounded-[10px] border border-[var(--z-border)] bg-[var(--z-surface-soft)]/60 py-1.5 text-[11px] font-semibold text-[var(--z-muted)] transition-colors hover:border-[var(--z-border-strong)] hover:text-[var(--z-text)]"
                    >
                      {shortcut.label}
                    </Link>
                  ))}
                </div>
              </SpotlightCard>
            </Tilt3DCard>

            <SpotlightCard className="p-4 shadow-[var(--z-shadow-soft)]">
              <FollowSuggestions />
            </SpotlightCard>

            <footer className="flex flex-col gap-2 px-1 text-[11px] text-[var(--z-muted)]">
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {[
                  { label: "About", href: "/settings/about" },
                  { label: "Help", href: "/settings/help" },
                  { label: "Roadmap", href: "/roadmap" },
                  { label: "Settings", href: "/settings" },
                ].map((item) => (
                  <Link001
                    key={item.label}
                    href={item.href}
                    className="text-[11px] text-[var(--z-muted)] hover:text-[var(--z-text)]"
                  >
                    {item.label}
                  </Link001>
                ))}
              </div>
              <span>© {new Date().getFullYear()} Zynon</span>
            </footer>
          </div>
        </aside>
      </div>

    </AppShell>
  );
}
