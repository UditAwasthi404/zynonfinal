"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { FeedPostCard } from "@/components/feed/feed-post-card";
import { MediaFrame } from "@/components/media/media-frame";
import { Button } from "@/components/ui/button";
import { Modal } from "./modal";

export function PostsGrid({
  posts,
  isOwnProfile,
  onDeleted,
  onPostUpdated,
}: {
  posts: PostItem[];
  isOwnProfile: boolean;
  onDeleted: (postId: string) => void;
  onPostUpdated?: (post: PostItem) => void;
}) {
  const [selected, setSelected] = useState<PostItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (!selected) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deletePost(selected.id);
      onDeleted(selected.id);
      setSelected(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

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
        <h3 className="z-page-title">No posts yet</h3>
        <p className="z-page-sub mt-2 max-w-xs">
          {isOwnProfile
            ? "When you share, they show up here."
            : "When they share, you’ll see it here."}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {posts.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => {
              setSelected(post);
              setError(null);
            }}
            className="group relative aspect-square overflow-hidden rounded-[var(--z-radius)] bg-[var(--z-surface-soft)] ring-1 ring-[var(--z-border)]/60 transition duration-200 hover:ring-[var(--z-accent)]/40"
          >
            <MediaFrame
              src={post.imageUrl}
              mediaType={post.mediaType}
              alt={post.caption ?? "Post"}
              mode="grid"
              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[color-mix(in_srgb,var(--z-text)_25%,transparent)] to-transparent opacity-0 transition group-hover:opacity-100" />
          </button>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        title="Post"
        onClose={() => setSelected(null)}
        wide
      >
        {selected ? (
          <div className="space-y-3 p-3">
            <FeedPostCard
              post={selected}
              onUpdated={(next) => {
                setSelected(next);
                onPostUpdated?.(next);
              }}
            />
            {error ? (
              <p className="px-1 text-sm text-[var(--z-danger)]">{error}</p>
            ) : null}
            {isOwnProfile ? (
              <div className="flex flex-col gap-2">
                <Button
                  variant="secondary"
                  className="w-full"
                  disabled={deleting}
                  onClick={() => {
                    if (!selected) return;
                    void (async () => {
                      setDeleting(true);
                      setError(null);
                      try {
                        await api.archivePost(selected.id);
                        onDeleted(selected.id);
                        setSelected(null);
                      } catch (err) {
                        setError(
                          err instanceof ApiError
                            ? err.message
                            : "Archive failed",
                        );
                      } finally {
                        setDeleting(false);
                      }
                    })();
                  }}
                >
                  Archive
                </Button>
                <Button
                  variant="danger"
                  className="w-full"
                  disabled={deleting}
                  onClick={() => void remove()}
                >
                  {deleting ? "Working…" : "Delete post"}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </>
  );
}
