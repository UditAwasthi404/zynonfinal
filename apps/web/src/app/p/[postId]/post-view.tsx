"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { postNeighbors } from "@/lib/post-nav";
import { postPath } from "@/lib/post-url";
import { useMediaQuery } from "@/lib/use-media-query";
import { CommentsPanel } from "@/components/feed/comments-panel";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { PostSkeleton } from "@/components/ui/skeleton";
import { LoadingScreen } from "@/components/ui/loading-screen";

export function PostView({ postId }: { postId: string }) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [post, setPost] = useState<PostItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const desktop = useMediaQuery("(min-width: 1024px)");
  // Only rendered after auth resolves on the client, so reading
  // sessionStorage here can't cause a hydration mismatch.
  const nav = useMemo(
    () =>
      typeof window === "undefined"
        ? { prev: null, next: null, index: -1, total: 0 }
        : postNeighbors(postId),
    [postId],
  );

  useEffect(() => {
    if (nav.prev) router.prefetch(postPath(nav.prev));
    if (nav.next) router.prefetch(postPath(nav.next));
  }, [nav, router]);

  const go = useCallback(
    (id: string | null) => {
      if (id) router.replace(postPath(id), { scroll: true });
    },
    [router],
  );

  // ←/→ (and J/K) step through the grid the post was opened from.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select, [contenteditable='true']") || t.closest('[role="dialog"]'))) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const k = e.key;
      if ((k === "ArrowLeft" || k === "k") && nav.prev) {
        e.preventDefault();
        go(nav.prev);
      } else if ((k === "ArrowRight" || k === "j") && nav.next) {
        e.preventDefault();
        go(nav.next);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav, go]);

  const load = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError(null);
    try {
      setPost(await api.getPost(postId));
    } catch (err) {
      setPost(null);
      setError(err instanceof ApiError ? err.message : "Could not load post");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(`/p/${postId}`)}`);
      return;
    }
    void load();
  }, [authLoading, user, router, load, postId]);

  if (authLoading || !user) {
    return <LoadingScreen label="Opening post…" />;
  }

  return (
    <AppShell>
      <main
        className={[
          "z-enter mx-auto w-full",
          desktop ? "z-main-wide" : "z-main max-w-xl px-0 sm:px-4",
        ].join(" ")}
      >
        <header className="z-page-header px-3 sm:px-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.history.length > 1) router.back();
                else router.push("/");
              }}
              className="z-icon-btn !h-9 !w-9"
              aria-label="Go back"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <div>
              <h1 className="z-page-title text-lg">Post</h1>
              {post?.author ? (
                <p className="z-page-sub">
                  by{" "}
                  <Link
                    href={`/${post.author.username}`}
                    className="font-medium text-[var(--z-text)] hover:underline"
                  >
                    @{post.author.username}
                  </Link>
                  {post.collaborators?.map((c, i, all) => (
                    <span key={c.id}>
                      {i === all.length - 1 ? " and " : ", "}
                      <Link
                        href={`/${c.username}`}
                        className="font-medium text-[var(--z-text)] hover:underline"
                      >
                        @{c.username}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
          </div>
        </header>

        {loading ? (
          <PostSkeleton />
        ) : error || !post ? (
          <EmptyState
            icon={<EmptyIcon name="camera" />}
            title="Post unavailable"
            description={
              error ?? "This post may have been deleted or is private."
            }
            action={
              <Button variant="secondary" onClick={() => router.push("/")}>
                Back to feed
              </Button>
            }
          />
        ) : (
          <div
            key={post.id}
            className={
              desktop
                ? "z-fade-in grid grid-cols-[minmax(0,1fr)_minmax(340px,400px)] items-start gap-6"
                : "z-fade-in"
            }
          >
            <FeedPostCard
              post={post}
              onUpdated={setPost}
              onRemoved={() =>
                router.replace(post.author ? `/${post.author.username}` : "/")
              }
            />
            {desktop ? (
              <aside
                aria-label="Comments"
                className="sticky top-6 flex h-[min(calc(100dvh-48px),820px)] flex-col overflow-hidden rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)]"
              >
                <p className="shrink-0 border-b border-[var(--z-border)] px-5 py-3 text-sm font-semibold">
                  Comments
                  {typeof post.commentsCount === "number" && post.commentsCount > 0 ? (
                    <span className="ml-1.5 font-normal text-[var(--z-muted)]">
                      {post.commentsCount}
                    </span>
                  ) : null}
                </p>
                <CommentsPanel
                  active
                  post={post}
                  onCountChange={(n) =>
                    setPost((p) => (p && p.commentsCount !== n ? { ...p, commentsCount: n } : p))
                  }
                />
              </aside>
            ) : null}
          </div>
        )}

        {nav.total > 1 ? (
          <>
            {nav.prev ? (
              <button
                type="button"
                aria-label="Previous post"
                title="Previous (←)"
                onClick={() => go(nav.prev)}
                className="z-post-nav left-[calc(var(--z-sidebar-collapsed,72px)+12px)] hidden lg:flex"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
                  <path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ) : null}
            {nav.next ? (
              <button
                type="button"
                aria-label="Next post"
                title="Next (→)"
                onClick={() => go(nav.next)}
                className="z-post-nav right-3 hidden lg:flex"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
                  <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ) : null}
            <p className="sr-only" aria-live="polite">
              Post {nav.index + 1} of {nav.total}. Use left and right arrow keys to move between posts.
            </p>
          </>
        ) : null}
      </main>
    </AppShell>
  );
}
