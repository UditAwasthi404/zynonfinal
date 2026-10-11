"use client";

import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Modal } from "./modal";

export function PostsGrid({
  posts,
  isOwnProfile,
  onDeleted,
}: {
  posts: PostItem[];
  isOwnProfile: boolean;
  onDeleted: (postId: string) => void;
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
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-[var(--ig-text)]">
          <svg
            viewBox="0 0 24 24"
            className="h-8 w-8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
        </div>
        <h3 className="text-2xl font-bold tracking-tight">No Posts Yet</h3>
        <p className="mt-2 max-w-xs text-sm text-[var(--ig-muted)]">
          {isOwnProfile
            ? "When you share photos, they will appear on your profile."
            : "When this person shares photos, you’ll see them here."}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-0.5 md:gap-1">
        {posts.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => {
              setSelected(post);
              setError(null);
            }}
            className="group relative aspect-square overflow-hidden bg-[var(--ig-row-hover)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.imageUrl}
              alt={post.caption ?? "Post"}
              className="h-full w-full object-cover transition duration-200 group-hover:opacity-90"
            />
            <div className="pointer-events-none absolute inset-0 bg-black/0 transition group-hover:bg-black/15" />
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
          <div className="flex flex-col md:flex-row">
            <div className="flex min-h-64 flex-1 items-center justify-center bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selected.imageUrl}
                alt={selected.caption ?? "Post"}
                className="max-h-[60dvh] w-full object-contain"
              />
            </div>
            <div className="flex w-full flex-col border-t border-[var(--ig-border)] p-4 md:w-72 md:border-l md:border-t-0">
              {selected.caption ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed">
                  {selected.caption}
                </p>
              ) : (
                <p className="text-sm text-[var(--ig-muted)]">No caption</p>
              )}
              <p className="mt-3 text-xs text-[var(--ig-muted)]">
                {new Date(selected.createdAt).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </p>
              {error ? (
                <p className="mt-3 text-sm text-[#ed4956]">{error}</p>
              ) : null}
              {isOwnProfile ? (
                <Button
                  variant="danger"
                  className="mt-auto pt-4"
                  disabled={deleting}
                  onClick={() => void remove()}
                >
                  {deleting ? "Deleting…" : "Delete post"}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
