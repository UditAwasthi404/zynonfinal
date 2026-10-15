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
import { MediaFrame } from "@/components/media/media-frame";
import { NewPostModal } from "@/components/profile/new-post-modal";
import { Modal } from "@/components/profile/modal";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingScreen } from "@/components/ui/loading-screen";

const EXPLORE_KEY = "explore:first";

type ExploreCache = { items: PostItem[]; nextCursor: string | null };

/** Pseudo-random masonry height class from post id (stable across renders). */
function pinHeightClass(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h + id.charCodeAt(i) * (i + 3)) % 5;
  return (
    [
      "aspect-[4/5]",
      "aspect-square",
      "aspect-[3/4]",
      "aspect-[2/3]",
      "aspect-[5/6]",
    ][h] ?? "aspect-[4/5]"
  );
}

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
  const [active, setActive] = useState<PostItem | null>(null);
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
          () => api.getExplore({ limit: 24 }),
          { ttlMs: CacheTTL.explore, staleWhileRevalidate: true },
        );
        setItems(page.items);
        cursorRef.current = page.nextCursor;
        setCursor(page.nextCursor);
      } else {
        const page = await api.getExplore({
          cursor: cursorRef.current ?? undefined,
          limit: 24,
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
            <p className="z-page-sub">Discover posts from the community</p>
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
              <svg
                viewBox="0 0 24 24"
                className="h-7 w-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <circle cx="12" cy="12" r="9" />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m9.2 14.8 5.2-1.6 1.6-5.2-5.2 1.6L9.2 14.8z"
                />
              </svg>
            }
          />
        ) : (
          <>
            <div className="columns-2 gap-3 sm:columns-3 lg:columns-4 xl:columns-5">
              {items.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setActive(post)}
                  className="group mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl bg-[var(--z-surface-soft)] text-left ring-1 ring-[var(--z-border)] transition hover:ring-[var(--z-text)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--z-accent)]"
                >
                  <div
                    className={[
                      "relative w-full overflow-hidden",
                      pinHeightClass(post.id),
                    ].join(" ")}
                  >
                    <MediaFrame
                      src={post.imageUrl}
                      mediaType={post.mediaType}
                      alt={post.caption ?? "Post"}
                      mode="grid"
                      muted
                      className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 transition group-hover:opacity-100" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 text-xs text-white opacity-0 transition group-hover:opacity-100">
                      <span className="truncate font-medium">
                        {post.author ? `@${post.author.username}` : ""}
                      </span>
                      {typeof post.likesCount === "number" ? (
                        <span className="shrink-0 tabular-nums">
                          {post.likesCount.toLocaleString()} ♥
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              ))}
            </div>
            {cursor ? (
              <div className="flex justify-center pt-6">
                <Button
                  variant="secondary"
                  disabled={loadingMore}
                  onClick={() => void load(false)}
                >
                  {loadingMore ? "Loading…" : "Load more"}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </main>

      <Modal
        open={Boolean(active)}
        title={active?.author ? `@${active.author.username}` : "Post"}
        onClose={() => setActive(null)}
        size="lg"
        bodyClassName="!p-0"
      >
        {active ? (
          <FeedPostCard
            key={active.id}
            post={active}
            onUpdated={(next) => {
              setActive(next);
              setItems((prev) =>
                prev.map((p) => (p.id === next.id ? next : p)),
              );
            }}
            onRemoved={(id) => {
              setActive(null);
              setItems((prev) => prev.filter((p) => p.id !== id));
            }}
          />
        ) : null}
      </Modal>

      <NewPostModal
        open={newPostOpen}
        onClose={() => setNewPostOpen(false)}
        onQueued={() => setNewPostOpen(false)}
      />
    </AppShell>
  );
}
