"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem, SaveCollection } from "@/lib/types";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { SettingsPage } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

type Filter = "all" | "uncategorized" | string;

export default function SavedSettingsPage() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [collections, setCollections] = useState<SaveCollection[]>([]);
  const [uncategorizedCount, setUncategorizedCount] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [newName, setNewName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    const meta = await api.listCollections();
    setCollections(meta.collections);
    setUncategorizedCount(meta.uncategorizedCount);
  }, []);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const opts =
        filter === "all"
          ? undefined
          : filter === "uncategorized"
            ? { collectionId: null as string | null }
            : { collectionId: filter };
      setPosts(await api.listSavedPosts(opts));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load saved");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadMeta().catch(() => undefined);
  }, [loadMeta]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function onCreateCollection(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setError(null);
    try {
      const created = await api.createCollection(name);
      setNewName("");
      await loadMeta();
      setFilter(created.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create");
    }
  }

  async function onDeleteCollection(id: string) {
    if (!window.confirm("Delete this collection? Posts stay saved under All.")) {
      return;
    }
    try {
      await api.deleteCollection(id);
      if (filter === id) setFilter("all");
      await loadMeta();
      await loadPosts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  async function moveToCollection(postId: string) {
    const choices = [
      "all (uncategorized)",
      ...collections.map((c) => c.name),
    ];
    const pick = window.prompt(
      `Move to collection:\n${choices.map((c, i) => `${i}: ${c}`).join("\n")}\nEnter number`,
      "0",
    );
    if (pick === null) return;
    const idx = Number(pick);
    if (!Number.isFinite(idx) || idx < 0 || idx >= choices.length) return;
    const collectionId = idx === 0 ? null : collections[idx - 1]!.id;
    try {
      await api.moveSavedPost(postId, collectionId);
      await loadMeta();
      await loadPosts();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not move");
    }
  }

  return (
    <SettingsPage
      title="Saved"
      description="Bookmark posts into collections. Unsave from any post to remove it."
    >
      <form onSubmit={onCreateCollection} className="mb-4 flex gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New collection name"
          className="flex-1"
          maxLength={60}
        />
        <Button type="submit" disabled={!newName.trim()}>
          Create
        </Button>
      </form>

      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip
          active={filter === "all"}
          onClick={() => setFilter("all")}
          label="All"
        />
        <FilterChip
          active={filter === "uncategorized"}
          onClick={() => setFilter("uncategorized")}
          label={`All posts (${uncategorizedCount})`}
        />
        {collections.map((c) => (
          <div key={c.id} className="flex items-center gap-1">
            <FilterChip
              active={filter === c.id}
              onClick={() => setFilter(c.id)}
              label={`${c.name} (${c.postsCount})`}
            />
            <button
              type="button"
              className="text-xs text-[var(--z-muted)] hover:text-[var(--z-danger)]"
              onClick={() => void onDeleteCollection(c.id)}
              aria-label={`Delete ${c.name}`}
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
      {loading ? (
        <SettingsRowSkeleton />
      ) : posts.length === 0 ? (
        <p className="rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-10 text-center text-sm text-[var(--z-muted)]">
          No saved posts in this view.
        </p>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <div key={post.id} className="space-y-2">
              <FeedPostCard
                post={post}
                onUpdated={(next) => {
                  if (next.savedByViewer === false) {
                    setPosts((prev) => prev.filter((p) => p.id !== next.id));
                    void loadMeta();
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
              <button
                type="button"
                className="px-1 text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-accent)]"
                onClick={() => void moveToCollection(post.id)}
              >
                Move to collection…
              </button>
            </div>
          ))}
        </div>
      )}
    </SettingsPage>
  );
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "rounded-full px-3 py-1 text-xs font-semibold transition",
        active
          ? "bg-[var(--z-text)] text-[var(--z-bg)]"
          : "bg-[var(--z-surface-soft)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
      ].join(" ")}
    >
      {label}
    </button>
  );
}
