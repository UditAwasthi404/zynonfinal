"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { postPath } from "@/lib/post-url";
import { setPostNav } from "@/lib/post-nav";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { MediaFrame } from "@/components/media/media-frame";
import { EmptyState } from "@/components/ui/empty-state";
import { GridSkeleton } from "@/components/ui/skeleton";
import { LoadingScreen } from "@/components/ui/loading-screen";

export function TagView({ tag }: { tag: string }) {
  const name = tag.replace(/^#/, "");
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<PostItem[]>([]);
  const [tagName, setTagName] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!name) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.postsByTag(name, { limit: 40 });
      setTagName(res.name);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load tag");
    } finally {
      setLoading(false);
    }
  }, [name]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/login?next=/tag/${encodeURIComponent(name)}`);
      return;
    }
    if (user) void load();
  }, [authLoading, user, load, router, name]);

  if (authLoading || !user) return <LoadingScreen />;

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-4xl px-4 py-6">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--z-muted)]">
          Hashtag
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          #{tagName}
        </h1>
        {error ? (
          <p className="mt-4 text-sm text-red-600">{error}</p>
        ) : null}
        {loading ? (
          <GridSkeleton />
        ) : items.length === 0 ? (
          <EmptyState
            title="No public posts yet"
            description="When people use this tag on a public post, it will show up here."
          />
        ) : (
          <div className="mt-6 grid grid-cols-3 gap-1 sm:gap-2">
            {items.map((post) => (
              <Link
                key={post.id}
                href={postPath(post.id)}
                onClick={() => setPostNav(items.map((p) => p.id))}
                aria-label={`Post${post.author?.username ? ` by ${post.author.username}` : ""}${post.caption ? `: ${post.caption.slice(0, 80)}` : ""}`}
                className="relative aspect-square overflow-hidden bg-[var(--z-surface-soft)]"
              >
                <MediaFrame
                  src={post.imageUrl}
                  mediaType={post.mediaType}
                  alt={post.altText ?? post.caption ?? `#${tagName}`}
                  mode="grid"
                />
              </Link>
            ))}
          </div>
        )}
      </main>
    </AppShell>
  );
}
