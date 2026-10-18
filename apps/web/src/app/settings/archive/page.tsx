"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { SettingsPage } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function ArchiveSettingsPage() {
  const t = useT();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPosts(await api.listArchivedPosts());
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load archive",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function unarchive(postId: string) {
    setBusyId(postId);
    setError(null);
    try {
      await api.unarchivePost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not unarchive");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SettingsPage
      title="Archive"
      description="Archived posts are hidden from your profile and home feed. Only you can see them here."
    >
      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
      {loading ? (
        <SettingsRowSkeleton />
      ) : posts.length === 0 ? (
        <p className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-10 text-center text-sm text-[var(--z-muted)]">
          {t("No archived posts. Archive from your profile post menu.")}
        </p>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <div key={post.id} className="space-y-2">
              <FeedPostCard post={post} />
              <Button
                variant="secondary"
                className="w-full"
                disabled={busyId === post.id}
                onClick={() => void unarchive(post.id)}
              >
                {busyId === post.id ? "Restoring…" : "Show on profile"}
              </Button>
            </div>
          ))}
        </div>
      )}
    </SettingsPage>
  );
}
