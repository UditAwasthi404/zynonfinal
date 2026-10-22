"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ApiError, api } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import { setPostNav } from "@/lib/post-nav";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { PostItem } from "@/lib/types";
import { onPostUploaded } from "@/providers/upload-queue-provider";
import { MediaFrame } from "@/components/media/media-frame";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { GridSkeleton } from "@/components/ui/skeleton";
import { interestLabel, readInterests } from "@/lib/interests";
import { compactCount } from "@/lib/format";

const EXPLORE_KEY = "explore:first";

type ExploreCache = { items: PostItem[]; nextCursor: string | null };

const BASE_FILTERS = [
  "Architecture",
  "Design",
  "3D Art",
  "Photography",
  "Nature",
  "Minimal",
  "Abstract",
];

const isVideo = (p: PostItem) => p.mediaType === "VIDEO" || Boolean(p.isReel);

type ExploreBlock = {
  tall: PostItem | null;
  side: "left" | "right";
  items: PostItem[];
};

function buildExploreBlocks(items: PostItem[]): ExploreBlock[] {
  const queue = [...items];
  const out: ExploreBlock[] = [];
  let tallCount = 0;
  while (queue.length) {
    const vi = queue.slice(0, 6).findIndex(isVideo);
    if (vi >= 0 && queue.length >= 5) {
      const [tall] = queue.splice(vi, 1);
      out.push({
        tall: tall!,
        side: tallCount % 2 === 0 ? "right" : "left",
        items: queue.splice(0, 4),
      });
      tallCount += 1;
    } else {
      out.push({ tall: null, side: "left", items: queue.splice(0, 3) });
    }
  }
  return out;
}

function ExploreTile({
  post,
  tall,
  className = "",
  onOpen,
}: {
  post: PostItem;
  tall?: boolean;
  className?: string;
  onOpen?: () => void;
}) {
  const video = isVideo(post);
  const label = [
    video ? "Reel" : "Post",
    post.author?.username ? `by ${post.author.username}` : "",
    typeof post.likesCount === "number" ? `${post.likesCount} likes` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Link
      href={postPath(post.id)}
      onClick={onOpen}
      aria-label={label}
      className={[
        "group relative block overflow-hidden rounded-[10px] bg-[var(--z-surface-soft)] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--z-text)] md:rounded-[16px]",
        tall ? "h-full" : "aspect-square",
        className,
      ].join(" ")}
    >
      <MediaFrame
        src={post.imageUrl}
        mediaType={post.mediaType}
        alt={post.altText || post.caption || "Post"}
        mode="grid"
        muted
        className="h-full w-full object-cover"
      />
      {video ? (
        <svg
          viewBox="0 0 24 24"
          className="absolute right-2 top-2 h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
          fill="currentColor"
          aria-hidden
        >
          <path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 4.5v7l6-3.5-6-3.5Z" />
        </svg>
      ) : (post.media?.length ?? 0) > 1 ? (
        <svg
          viewBox="0 0 24 24"
          className="absolute right-2 top-2 h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]"
          fill="currentColor"
          aria-hidden
        >
          <path d="M8 3h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-1V7a2 2 0 0 0-2-2H6V5a2 2 0 0 1 2-2ZM3 8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Z" />
        </svg>
      ) : null}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-5 bg-black/40 text-[14px] font-bold text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        {typeof post.likesCount === "number" ? (
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3.1 4.5 6.9 4.5c2 0 3.6 1.1 5.1 3 1.5-1.9 3.1-3 5.1-3 3.8 0 6 3.8 4.5 7.3C19.5 16.4 12 21 12 21Z" />
            </svg>
            {compactCount(post.likesCount)}
          </span>
        ) : null}
        {typeof post.commentsCount === "number" ? (
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
              <path d="M12 3C6.5 3 2 6.9 2 11.7c0 2.6 1.3 4.9 3.4 6.5L4.6 22l4.3-2.3c1 .3 2 .4 3.1.4 5.5 0 10-3.9 10-8.7S17.5 3 12 3Z" />
            </svg>
            {compactCount(post.commentsCount)}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

/** Explore grid used on Search (empty query) and standalone Explore route. */
export function ExploreFeed({ showFilters = true }: { showFilters?: boolean }) {
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("All");
  // Onboarding interests come first, then the stock topics.
  const [filters, setFilters] = useState<string[]>(["All", ...BASE_FILTERS]);
  useEffect(() => {
    const mine = readInterests().map(interestLabel);
    if (!mine.length) return;
    const seen = new Set<string>();
    setFilters(["All", ...mine, ...BASE_FILTERS].filter((f) => (seen.has(f) ? false : (seen.add(f), true))));
  }, []);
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
  }, [load]);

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

  const blocks = useMemo(() => buildExploreBlocks(visible), [visible]);
  const openFromGrid = () =>
    setPostNav(
      blocks
        .flatMap((b) =>
          !b.tall
            ? b.items
            : b.side === "left"
              ? [b.tall, ...b.items]
              : [...b.items.slice(0, 2), b.tall, ...b.items.slice(2)],
        )
        .map((p) => p.id),
    );

  return (
    <div>
      {showFilters ? (
        <div className="mb-5 flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {filters.map((f) => {
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={[
                  "relative shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors",
                  active
                    ? "text-[var(--z-bg)]"
                    : "bg-[var(--z-surface-soft)] text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
                ].join(" ")}
              >
                {active ? (
                  <motion.span
                    layoutId="z-explore-filter-pill"
                    transition={{ type: "spring", stiffness: 400, damping: 28 }}
                    className="pointer-events-none absolute inset-0 rounded-full bg-[var(--z-text)]"
                  />
                ) : null}
                <span className="relative z-10">{f}</span>
              </button>
            );
          })}
        </div>
      ) : null}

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
          <div className="flex flex-col gap-1.5 md:gap-2.5">
            {blocks.map((block, bi) =>
              block.tall ? (
                <div key={bi} className="grid grid-cols-3 grid-rows-2 gap-1.5 md:gap-2.5">
                  <ExploreTile
                    post={block.tall}
                    onOpen={openFromGrid}
                    tall
                    className={
                      block.side === "left"
                        ? "col-start-1 row-span-2 row-start-1"
                        : "col-start-3 row-span-2 row-start-1"
                    }
                  />
                  {block.items.map((post) => (
                    <ExploreTile key={post.id} post={post} onOpen={openFromGrid} />
                  ))}
                </div>
              ) : (
                <div key={bi} className="grid grid-cols-3 gap-1.5 md:gap-2.5">
                  {block.items.map((post) => (
                    <ExploreTile key={post.id} post={post} onOpen={openFromGrid} />
                  ))}
                </div>
              ),
            )}
          </div>
          {cursor ? (
            <div ref={sentinelRef} className="flex justify-center py-8">
              {loadingMore ? (
                <span
                  className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--z-border)] border-t-[var(--z-text)]"
                  aria-label="Loading more"
                />
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
