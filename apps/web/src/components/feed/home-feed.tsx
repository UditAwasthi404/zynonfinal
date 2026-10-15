"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { NewPostModal } from "@/components/profile/new-post-modal";
import { StoriesTray } from "@/components/stories/stories-tray";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { FeedPostCard } from "./feed-post-card";
import { FollowSuggestions } from "./follow-suggestions";

export function HomeFeed() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newPostOpen, setNewPostOpen] = useState(false);

  const load = useCallback(async (reset = false) => {
    if (reset) {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }
    try {
      const page = await api.getFeed({
        cursor: reset ? undefined : (cursorRef.current ?? undefined),
        limit: 10,
      });
      setItems((prev) => (reset ? page.items : [...prev, ...page.items]));
      cursorRef.current = page.nextCursor;
      setCursor(page.nextCursor);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load feed");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    void load(true);
  }, [authLoading, user, router, load]);

  if (authLoading || !user) {
    return <LoadingScreen label="Opening Home…" />;
  }

  return (
    <AppShell onCreate={() => setNewPostOpen(true)}>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <p className="z-glyph mb-1.5">Home</p>
            <h1 className="z-page-title">Feed</h1>
            <p className="z-page-sub">From people you follow</p>
          </div>
          <Button onClick={() => setNewPostOpen(true)}>New post</Button>
        </header>

        <StoriesTray />
        <FollowSuggestions />

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-pulse)]">{error}</p>
        ) : null}

        {loading ? (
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
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 12h3l2-6 3 12 2-6h6" />
              </svg>
            }
            action={
              <>
                <Button onClick={() => setNewPostOpen(true)}>New post</Button>
                <Button variant="secondary" onClick={() => router.push("/explore")}>
                  Explore
                </Button>
              </>
            }
          />
        ) : (
          <div className="flex flex-col gap-6">
            {items.map((post) => (
              <FeedPostCard
                key={post.id}
                post={post}
                onUpdated={(next) => {
                  setItems((prev) =>
                    prev.map((p) => (p.id === next.id ? next : p)),
                  );
                }}
                onRemoved={(id) => {
                  setItems((prev) => prev.filter((p) => p.id !== id));
                }}
              />
            ))}
            {cursor ? (
              <div className="flex justify-center pt-2">
                <Button
                  variant="secondary"
                  disabled={loadingMore}
                  onClick={() => void load(false)}
                >
                  {loadingMore ? "Loading…" : "Load more"}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </main>

      <NewPostModal
        open={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        onCreated={(post) => {
          setItems((prev) => [post, ...prev]);
        }}
      />
    </AppShell>
  );
}
