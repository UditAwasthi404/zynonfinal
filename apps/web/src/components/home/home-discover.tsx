"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import type { PostItem } from "@/lib/types";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import { MediaFrame } from "@/components/media/media-frame";
import { Skeleton } from "@/components/ui/skeleton";

const KEY = "home:discover";

export function HomeDiscover() {
  const [items, setItems] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const warm = cachePeek<{ items: PostItem[] }>(KEY);
    if (warm?.items?.length) {
      setItems(warm.items.slice(0, 8));
      setLoading(false);
    }
    void cachedQuery(
      KEY,
      () => api.getExplore({ limit: 8 }),
      { ttlMs: CacheTTL.explore, staleWhileRevalidate: true },
    )
      .then((page) => setItems(page.items.slice(0, 8)))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  if (!loading && items.length === 0) return null;

  return (
    <section
      className="mb-6 overflow-hidden rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)] z-enter"
      aria-label="Discover"
    >
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <div>
          <p className="text-[15px] font-semibold">Radar</p>
          <p className="text-[12px] text-[var(--z-muted)]">Trending on Explore</p>
        </div>
        <Link
          href="/explore"
          className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-[var(--z-accent-text)] transition hover:bg-[var(--z-accent-soft)]"
        >
          See all
        </Link>
      </div>

      <div className="grid grid-cols-4 gap-2 p-3 pt-2 sm:grid-cols-4">
        {loading && items.length === 0
          ? Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-[14px]" />
            ))
          : items.slice(0, 4).map((post) => (
              <Link
                key={post.id}
                href={postPath(post.id)}
                className="group relative aspect-[3/4] overflow-hidden rounded-[14px] bg-[var(--z-surface-soft)] one-press"
              >
                <MediaFrame
                  src={post.imageUrl}
                  mediaType={post.mediaType}
                  alt={post.caption ?? "Post"}
                  mode="grid"
                  muted
                  className="transition duration-300 group-hover:scale-105"
                />
                {(post.mediaType === "VIDEO" || post.isReel) ? (
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                    Reel
                  </span>
                ) : null}
              </Link>
            ))}
      </div>
    </section>
  );
}
