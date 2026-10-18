"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { postPath } from "@/lib/post-url";
import { MediaFrame } from "@/components/media/media-frame";
import { Button } from "@/components/ui/button";

export function PostsGrid({
  posts,
  isOwnProfile,
  onDeleted,
  onPostUpdated,
  emptyTitle = "No posts yet",
  emptyText,
  selectable = true,
}: {
  posts: PostItem[];
  isOwnProfile: boolean;
  onDeleted: (postId: string) => void;
  onPostUpdated?: (post: PostItem) => void;
  emptyTitle?: string;
  emptyText?: string;
  /** Bulk select/archive (only meaningful on your own Posts tab). */
  selectable?: boolean;
}) {
  void onPostUpdated;
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (posts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[14px] border border-dashed border-[var(--z-border)] bg-[var(--z-accent-soft)]/50">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6 text-[var(--z-accent)]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 12h3l2-5 3 10 2-5h6"
            />
          </svg>
        </div>
        <h3 className="z-page-title">{emptyTitle}</h3>
        <p className="z-page-sub mt-2 max-w-xs">
          {emptyText ??
            (isOwnProfile
              ? "When you share, they show up here."
              : "When they share, you’ll see it here.")}
        </p>
      </div>
    );
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function archiveSelected() {
    if (!selected.size || busy) return;
    setBusy(true);
    setError(null);
    try {
      const ids = [...selected];
      await api.bulkArchivePosts(ids);
      for (const id of ids) onDeleted(id);
      setSelected(new Set());
      setSelectMode(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {isOwnProfile && selectable ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-accent)]"
            onClick={() => {
              setSelectMode((v) => !v);
              setSelected(new Set());
              setError(null);
            }}
          >
            {selectMode ? "Cancel" : "Select"}
          </button>
          {selectMode ? (
            <Button
              variant="secondary"
              className="h-8 px-3 text-xs"
              disabled={!selected.size || busy}
              onClick={() => void archiveSelected()}
            >
              {busy
                ? "Archiving…"
                : `Archive${selected.size ? ` (${selected.size})` : ""}`}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="mb-2 text-sm text-[var(--z-danger)]">{error}</p>
      ) : null}
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {posts.map((post) => {
          const isSelected = selected.has(post.id);
          const inner = (
            <>
              <MediaFrame
                src={post.imageUrl}
                mediaType={post.mediaType}
                alt={post.caption ?? "Post"}
                mode="grid"
                className="transition duration-200 group-hover:scale-[1.02]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[color-mix(in_srgb,var(--z-text)_25%,transparent)] to-transparent opacity-0 transition group-hover:opacity-100" />
              {selectMode ? (
                <span
                  className={[
                    "absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border-2 text-[10px] font-bold text-white",
                    isSelected
                      ? "border-[var(--z-accent)] bg-[var(--z-accent)]"
                      : "border-white/80 bg-black/35",
                  ].join(" ")}
                >
                  {isSelected ? "✓" : ""}
                </span>
              ) : null}
            </>
          );

          if (selectMode) {
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => toggle(post.id)}
                className={[
                  "group relative aspect-square overflow-hidden rounded-[var(--z-radius)] bg-[var(--z-surface-soft)] ring-1 transition duration-200",
                  isSelected
                    ? "ring-[var(--z-accent)]"
                    : "ring-[var(--z-border)]/60",
                ].join(" ")}
              >
                {inner}
              </button>
            );
          }

          return (
            <Link
              key={post.id}
              href={postPath(post.id)}
              className="group relative aspect-square overflow-hidden rounded-[var(--z-radius)] bg-[var(--z-surface-soft)] ring-1 ring-[var(--z-border)]/60 transition duration-200 hover:ring-[var(--z-accent)]/40"
            >
              {inner}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
