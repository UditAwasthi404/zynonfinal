"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { SettingsPage } from "@/components/settings/settings-page";

export default function SavedSettingsPage() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPosts(await api.listSavedPosts());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load saved");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SettingsPage
      title="Saved"
      description="Posts you've saved. Unsave from any post to remove it here."
    >
      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
      {loading ? (
        <p className="text-sm text-[var(--z-muted)]">Loading…</p>
      ) : posts.length === 0 ? (
        <p className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-10 text-center text-sm text-[var(--z-muted)]">
          No saved posts yet. Tap the bookmark on a post to save it.
        </p>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <FeedPostCard
              key={post.id}
              post={post}
              onUpdated={(next) => {
                if (next.savedByViewer === false) {
                  setPosts((prev) => prev.filter((p) => p.id !== next.id));
                } else {
                  setPosts((prev) =>
                    prev.map((p) => (p.id === next.id ? next : p)),
                  );
                }
              }}
              onRemoved={(id) => {
                setPosts((prev) => prev.filter((p) => p.id !== id));
              }}
            />
          ))}
        </div>
      )}
    </SettingsPage>
  );
}
