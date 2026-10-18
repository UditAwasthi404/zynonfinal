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
      className="mb-3 overflow-hidden border-[1.5px] border-[var(--z-border-strong)] bg-[var(--z-surface)] shadow-[var(--z-shadow-soft)] z-enter"
      aria-label="Discover"
    >
      <div className="flex items-center justify-between border-b-[1.5px] border-[var(--z-border)] px-3 py-2.5">
        <div>
          <p className="z-glyph">Radar</p>
          <p className="text-[12px] text-[var(--z-muted)]">From Explore</p>
        </div>
        <Link
          href="/explore"
          className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[var(--z-text)] underline decoration-[var(--z-accent)] decoration-2 underline-offset-4"
        >
          All
        </Link>
      </div>

      <div className="grid grid-cols-4 gap-[2px] bg-[var(--z-border-strong)] p-[2px] sm:grid-cols-4">
        {loading && items.length === 0
          ? Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="aspect-[3/4] !rounded-none" />
            ))
          : items.slice(0, 4).map((post) => (
              <Link
                key={post.id}
                href={postPath(post.id)}
                className="group relative aspect-[3/4] overflow-hidden bg-[var(--z-bg)] one-press"
              >
                <MediaFrame
                  src={post.imageUrl}
                  mediaType={post.mediaType}
                  alt={post.caption ?? "Post"}
                  mode="grid"
                  muted
                  className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                {(post.mediaType === "VIDEO" || post.isReel) ? (
                  <span className="absolute left-1 top-1 border border-[var(--z-border-strong)] bg-[var(--z-accent)] px-1 py-0.5 text-[9px] font-extrabold uppercase text-[var(--z-accent-ink)]">
                    Reel
                  </span>
                ) : null}
              </Link>
            ))}
      </div>
    </section>
  );
}
