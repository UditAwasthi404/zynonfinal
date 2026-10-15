"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { onPostUploaded } from "@/providers/upload-queue-provider";
import { AppShell } from "@/components/layout/app-shell";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { NewPostModal } from "@/components/profile/new-post-modal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";

const EXPLORE_KEY = "explore:first";

type ExploreCache = { items: PostItem[]; nextCursor: string | null };

export default function ExplorePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newPostOpen, setNewPostOpen] = useState(false);
  const booted = useRef(false);

  const load = useCallback(async (reset = false) => {
    if (reset) {
      setError(null);
    } else {
      setLoadingMore(true);
    }
    try {
      if (reset) {
        const page = await cachedQuery(
          EXPLORE_KEY,
          () => api.getExplore({ limit: 12 }),
          { ttlMs: CacheTTL.explore, staleWhileRevalidate: true },
        );
        setItems(page.items);
        cursorRef.current = page.nextCursor;
        setCursor(page.nextCursor);
      } else {
        const page = await api.getExplore({
          cursor: cursorRef.current ?? undefined,
          limit: 12,
        });
        setItems((prev) => [...prev, ...page.items]);
        cursorRef.current = page.nextCursor;
        setCursor(page.nextCursor);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load explore");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/explore");
      return;
    }
    if (booted.current) return;
    booted.current = true;
    // Hydrate from localStorage only after mount (no Date.now in render)
    const cached = cachePeek<ExploreCache>(EXPLORE_KEY);
    if (cached) {
      setItems(cached.items);
      setCursor(cached.nextCursor);
      cursorRef.current = cached.nextCursor;
      setLoading(false);
    }
    void load(true);
  }, [authLoading, user, router, load]);

  useEffect(() => {
    return onPostUploaded((post) => {
      setItems((prev) => {
        if (prev.some((p) => p.id === post.id)) return prev;
        return [post, ...prev];
      });
    });
  }, []);

  if (authLoading || !user) {
    return <LoadingScreen label="Opening Explore…" />;
  }

  return (
    <AppShell onCreate={() => setNewPostOpen(true)}>
      <main className="z-main z-enter">
        <header className="z-page-header">
          <div>
            <h1 className="z-page-title">Explore</h1>
            <p className="z-page-sub">Popular and recent public posts</p>
          </div>
        </header>

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-accent)]">{error}</p>
        ) : null}

        {loading ? (
          <p className="py-16 text-center text-sm text-[var(--z-muted)]">
            Loading…
          </p>
        ) : items.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            description="Public posts from the community will show up here."
            icon={
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" strokeLinejoin="round" d="m9.2 14.8 5.2-1.6 1.6-5.2-5.2 1.6L9.2 14.8z" />
              </svg>
            }
          />
        ) : (
          <div className="flex flex-col gap-5">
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
        onQueued={() => setNewPostOpen(false)}
      />
    </AppShell>
  );
}
