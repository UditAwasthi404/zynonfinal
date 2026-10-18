"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { onPostUploaded } from "@/providers/upload-queue-provider";
import { AppShell } from "@/components/layout/app-shell";
import { MediaFrame } from "@/components/media/media-frame";
import { NewPostModal } from "@/components/profile/new-post-modal";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { GridSkeleton } from "@/components/ui/skeleton";

const EXPLORE_KEY = "explore:first";

type ExploreCache = { items: PostItem[]; nextCursor: string | null };

const FILTERS = [
  "All",
  "Architecture",
  "Design",
  "3D Art",
  "Photography",
  "Nature",
  "Minimal",
  "Abstract",
] as const;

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
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const booted = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (reset = false) => {
    if (reset) setError(null);
    else setLoadingMore(true);
    try {
      if (reset) {
        const page = await cachedQuery(
          EXPLORE_KEY,
          () => api.getExplore({ limit: 30 }),
          { ttlMs: CacheTTL.explore, staleWhileRevalidate: true },
        );
        setItems(page.items);
        cursorRef.current = page.nextCursor;
        setCursor(page.nextCursor);
      } else {
        const page = await api.getExplore({
          cursor: cursorRef.current ?? undefined,
          limit: 30,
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

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !cursor) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadingMore) {
          void load(false);
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [cursor, loadingMore, load]);

  const visible = useMemo(() => {
    if (filter === "All") return items;
    const needle = filter.toLowerCase().replace(/\s+/g, "");
    return items.filter((p) => {
      const hay = `${p.caption ?? ""} ${(p as { tags?: string[] }).tags?.join(" ") ?? ""}`.toLowerCase();
      return hay.includes(needle) || hay.includes(filter.toLowerCase());
    });
  }, [items, filter]);

  if (authLoading || !user) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-6">
        <GridSkeleton count={12} />
      </div>
    );
  }

  return (
    <AppShell onCreate={() => setNewPostOpen(true)}>
      <main className="mx-auto w-full max-w-[1100px] px-4 py-6 md:px-6 z-enter">
        <div className="mb-5 md:hidden">
          <button
            type="button"
            onClick={() => router.push("/search")}
            className="flex h-10 w-full items-center gap-2 rounded-full bg-[var(--z-surface)] px-4 text-[13px] text-[var(--z-muted)] shadow-[var(--z-shadow-soft)]"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m16.5 16.5 4 4" />
            </svg>
            Search creators, audio, tags…
          </button>
        </div>

        <div className="mb-5 flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={[
                  "shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                  active
                    ? "bg-[var(--z-like)] text-[var(--z-ink-fg)] shadow-[0_0_16px_rgba(255,79,115,0.35)]"
                    : "bg-[var(--z-surface)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
                ].join(" ")}
              >
                {f}
              </button>
            );
          })}
          <span className="ml-auto hidden shrink-0 text-[11px] font-semibold text-[var(--z-muted)] sm:inline">
            Curated grid
          </span>
        </div>

        {error ? (
          <p className="mb-4 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        {loading ? (
          <GridSkeleton count={12} />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No posts yet"
            description="When people share photos and videos, they'll show up here."
            icon={<EmptyIcon name="camera" />}
          />
        ) : (
          <>
            <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
              {visible.map((post, i) => {
                const tall = i % 7 === 0 || i % 5 === 2;
                return (
                  <Link
                    key={post.id}
                    href={postPath(post.id)}
                    className="group relative mb-3 block break-inside-avoid overflow-hidden rounded-xl bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)]"
                  >
                    <div
                      className={[
                        "relative",
                        tall ? "aspect-[3/4]" : "aspect-square",
                      ].join(" ")}
                    >
                      <MediaFrame
                        src={post.imageUrl}
                        mediaType={post.mediaType}
                        alt={post.caption ?? "Post"}
                        mode="grid"
                        muted
                        className="transition duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    {(post.mediaType === "VIDEO" || post.isReel) ? (
                      <span className="absolute right-2 top-2 rounded-full bg-[var(--z-text)] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[var(--z-bg)]">
                        REEL
                      </span>
                    ) : null}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent px-3 pb-2.5 pt-10 opacity-0 transition group-hover:opacity-100">
                      <div className="flex items-center gap-3 text-[12px] font-bold text-white">
                        {typeof post.likesCount === "number" ? (
                          <span>♥ {post.likesCount.toLocaleString()}</span>
                        ) : null}
                        {typeof post.commentsCount === "number" ? (
                          <span>💬 {post.commentsCount.toLocaleString()}</span>
                        ) : null}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
            {cursor ? (
              <div ref={sentinelRef} className="flex justify-center py-8">
                {loadingMore ? (
                  <span className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--z-border)] border-t-[var(--z-like)]" />
                ) : null}
              </div>
            ) : null}
          </>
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
