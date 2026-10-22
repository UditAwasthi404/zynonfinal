"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useContextMenu, type ContextMenuItem } from "@/components/ui/context-menu";
import { toast } from "@/components/ui/toaster";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { postAbsoluteUrl, postPath } from "@/lib/post-url";
import { setPostNav } from "@/lib/post-nav";
import { MediaFrame } from "@/components/media/media-frame";
import { Button } from "@/components/ui/button";
import { compactCount } from "@/lib/format";
import { CheckIcon } from "@/components/ui/icons";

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
            className="h-6 w-6 text-[var(--z-accent-text)]"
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
            className="text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-accent-text)]"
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
              {post.scheduledAt && Date.parse(post.scheduledAt) > Date.now() ? (
                <span
                  className="absolute left-2 top-2 z-[1] inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur"
                  title={`Scheduled for ${new Date(post.scheduledAt).toLocaleString()}`}
                >
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" strokeLinecap="round" /></svg>
                  {new Date(post.scheduledAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </span>
              ) : null}
              { !selectMode ? (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center gap-5 bg-gradient-to-t from-black/65 via-black/35 to-black/20 text-[15px] font-bold text-white opacity-0 backdrop-blur-[1.5px] transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                  aria-hidden
                >
                  <span className="flex items-center gap-1.5 drop-shadow">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                      <path d="M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.6 5 7 5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 16.4 12 21 12 21z" />
                    </svg>
                    {compactCount(post.likesCount ?? 0)}
                  </span>
                  <span className="flex items-center gap-1.5 drop-shadow">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                      <path d="M12 3a9 9 0 0 1 7.8 13.5L21 21l-4.6-1.2A9 9 0 1 1 12 3z" />
                    </svg>
                    {compactCount(post.commentsCount ?? 0)}
                  </span>
                </div>
              ) : null}
              {selectMode ? (
                <span
                  className={[
                    "absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border-2 text-[10px] font-bold text-white shadow-sm",
                    isSelected
                      ? "border-transparent bg-[image:var(--z-grad-primary)]"
                      : "border-white/80 bg-black/35",
                  ].join(" ")}
                >
                  {isSelected ? <CheckIcon size={14} aria-hidden /> : null}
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
            <GridTile
              key={post.id}
              post={post}
              allIds={posts.map((p) => p.id)}
              canManage={isOwnProfile && selectable}
              onSelect={() => {
                setSelectMode(true);
                setSelected(new Set([post.id]));
              }}
              onArchive={async () => {
                try {
                  await api.bulkArchivePosts([post.id]);
                  onDeleted(post.id);
                  toast.message("Archived", 1800);
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : "Could not archive");
                }
              }}
            >
              {inner}
            </GridTile>
          );
        })}
      </div>
    </div>
  );
}

/** Grid tile with a right-click / long-press menu. */
function GridTile({
  post,
  allIds,
  canManage,
  onSelect,
  onArchive,
  children,
}: {
  post: PostItem;
  allIds: string[];
  canManage: boolean;
  onSelect: () => void;
  onArchive: () => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const menu = useContextMenu(() => [
    { label: "Open", onSelect: () => { setPostNav(allIds); router.push(postPath(post.id)); } },
    {
      label: "Copy link",
      onSelect: () => {
        void navigator.clipboard
          ?.writeText(postAbsoluteUrl(post.id, window.location.origin))
          .then(() => toast.message("Link copied", 1800))
          .catch(() => toast.error("Couldn’t copy link"));
      },
    },
    ...(typeof navigator !== "undefined" && "share" in navigator
      ? [{ label: "Share…", onSelect: () => void navigator.share({ url: postAbsoluteUrl(post.id, window.location.origin) }).catch(() => {}) }]
      : []),
    ...(canManage
      ? (["separator", { label: "Select", onSelect }, { label: "Archive", danger: true, onSelect: onArchive }] as ContextMenuItem[])
      : []),
  ]);
  return (
    <>
      <Link
        href={postPath(post.id)}
        onClick={() => setPostNav(allIds)}
        {...menu.bind}
        aria-label={`${post.mediaType === "VIDEO" || post.isReel ? "Reel" : "Post"}${post.caption ? `: ${post.caption.slice(0, 80)}` : ""}${typeof post.likesCount === "number" ? `, ${post.likesCount} likes` : ""}`}
        className="group relative aspect-square overflow-hidden rounded-[var(--z-radius)] bg-[var(--z-surface-soft)] ring-1 ring-[var(--z-border)]/60 transition duration-200 hover:ring-[var(--z-accent)]/40"
      >
        {children}
      </Link>
      {menu.element}
    </>
  );
}
