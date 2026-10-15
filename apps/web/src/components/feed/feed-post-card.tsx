"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { CommentItem, PostItem } from "@/lib/types";
import { MediaFrame } from "@/components/media/media-frame";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { SharePostModal } from "./share-post-modal";

function formatTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const EMOJIS = ["😀", "😂", "❤️", "🔥", "👍", "👏", "🎉", "😍", "😢", "😮"];

export function FeedPostCard({
  post: initial,
  onUpdated,
}: {
  post: PostItem;
  onUpdated?: (post: PostItem) => void;
}) {
  const [post, setPost] = useState(initial);
  const [likeBusy, setLikeBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [commentBusy, setCommentBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const author = post.author;

  async function toggleLike() {
    if (likeBusy) return;
    setLikeBusy(true);
    setError(null);
    const prev = post;
    const nextLiked = !post.likedByViewer;
    const optimistic: PostItem = {
      ...post,
      likedByViewer: nextLiked,
      likesCount: Math.max(
        0,
        (post.likesCount ?? 0) + (nextLiked ? 1 : -1),
      ),
    };
    setPost(optimistic);
    onUpdated?.(optimistic);
    try {
      const res = nextLiked
        ? await api.likePost(post.id)
        : await api.unlikePost(post.id);
      const synced: PostItem = {
        ...optimistic,
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      };
      setPost(synced);
      onUpdated?.(synced);
    } catch (err) {
      setPost(prev);
      onUpdated?.(prev);
      setError(err instanceof ApiError ? err.message : "Could not update like");
    } finally {
      setLikeBusy(false);
    }
  }

  async function loadComments() {
    setShowComments(true);
    if (comments) return;
    try {
      setComments(await api.listComments(post.id));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load comments",
      );
      setComments([]);
    }
  }

  async function submitComment(e: React.FormEvent) {
    e.preventDefault();
    const text = commentText.trim();
    if (!text || commentBusy) return;
    setCommentBusy(true);
    setError(null);
    try {
      const created = await api.createComment(
        post.id,
        text,
        replyTo?.id,
      );
      setComments((prev) => {
        const list = prev ?? [];
        if (replyTo) {
          return list.map((c) =>
            c.id === replyTo.id
              ? { ...c, replies: [...(c.replies ?? []), created] }
              : c,
          );
        }
        return [...list, created];
      });
      setCommentText("");
      setReplyTo(null);
      const synced: PostItem = {
        ...post,
        commentsCount: (post.commentsCount ?? 0) + 1,
      };
      setPost(synced);
      onUpdated?.(synced);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not post comment",
      );
    } finally {
      setCommentBusy(false);
    }
  }

  async function toggleSave() {
    if (saveBusy || post.savedByViewer === undefined) return;
    setSaveBusy(true);
    setError(null);
    const prev = post;
    const nextSaved = !post.savedByViewer;
    const optimistic = { ...post, savedByViewer: nextSaved };
    setPost(optimistic);
    onUpdated?.(optimistic);
    try {
      if (nextSaved) await api.savePost(post.id);
      else await api.unsavePost(post.id);
    } catch (err) {
      setPost(prev);
      onUpdated?.(prev);
      setError(err instanceof ApiError ? err.message : "Could not update save");
    } finally {
      setSaveBusy(false);
    }
  }

  async function removeComment(commentId: string, parentId?: string | null) {
    try {
      await api.deleteComment(post.id, commentId);
      setComments((prev) => {
        if (!prev) return prev;
        if (parentId) {
          return prev.map((c) =>
            c.id === parentId
              ? {
                  ...c,
                  replies: (c.replies ?? []).filter((r) => r.id !== commentId),
                }
              : c,
          );
        }
        return prev.filter((c) => c.id !== commentId);
      });
      const synced: PostItem = {
        ...post,
        commentsCount: Math.max(0, (post.commentsCount ?? 1) - 1),
      };
      setPost(synced);
      onUpdated?.(synced);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not delete comment",
      );
    }
  }

  function renderComment(c: CommentItem, nested = false) {
    return (
      <li key={c.id} className={nested ? "ml-6 mt-1.5" : ""}>
        <div className="flex gap-2 text-sm">
          <Link
            href={`/${c.author.username}`}
            className="shrink-0 font-medium text-[var(--z-accent)] hover:underline"
          >
            {c.author.username}
          </Link>
          <span className="min-w-0 flex-1 whitespace-pre-wrap">{c.text}</span>
          <div className="flex shrink-0 items-start gap-2">
            {!nested ? (
              <button
                type="button"
                className="text-xs text-[var(--z-muted)] hover:text-[var(--z-text)]"
                onClick={() => {
                  setReplyTo(c);
                  setShowComments(true);
                }}
              >
                Reply
              </button>
            ) : null}
            {c.isOwn ? (
              <button
                type="button"
                className="text-xs text-[var(--z-muted)] hover:text-[var(--z-danger)]"
                onClick={() => void removeComment(c.id, c.parentId)}
              >
                Delete
              </button>
            ) : null}
          </div>
        </div>
        {c.replies?.length ? (
          <ul className="mt-1 space-y-1">
            {c.replies.map((r) => renderComment(r, true))}
          </ul>
        ) : null}
      </li>
    );
  }

  return (
    <article className="z-moment">
      <header className="flex items-center gap-3 px-4 py-4 sm:px-5">
        {author ? (
          <Link
            href={`/${author.username}`}
            className="flex min-w-0 flex-1 items-center gap-3"
          >
            <Avatar
              src={author.avatarUrl}
              name={author.fullName || author.username}
              size="sm"
              className="!h-10 !w-10"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">
                {author.fullName || author.username}
              </p>
              <p className="truncate text-xs leading-tight text-[var(--z-muted)]">
                @{author.username}
                <span className="mx-1.5 opacity-40">·</span>
                <time dateTime={post.createdAt}>{formatTime(post.createdAt)}</time>
              </p>
            </div>
          </Link>
        ) : (
          <p className="text-sm font-semibold">Post</p>
        )}
      </header>

      <div className="z-moment-media overflow-hidden">
        <MediaFrame
          src={post.imageUrl}
          mediaType={post.mediaType}
          alt={post.caption ?? "Post"}
          mode="feed"
          autoPlay={post.mediaType === "VIDEO"}
          muted
          loop
          controls={post.mediaType === "VIDEO"}
        />
      </div>

      <div className="space-y-3 px-4 py-4 sm:px-5">
        {post.caption ? (
          <p className="text-[0.95rem] leading-relaxed text-[var(--z-text)]">
            {author ? (
              <Link
                href={`/${author.username}`}
                className="mr-1.5 font-semibold text-[var(--z-accent)] hover:underline"
              >
                {author.username}
              </Link>
            ) : null}
            <span className="whitespace-pre-wrap">{post.caption}</span>
          </p>
        ) : null}

        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            aria-label={post.likedByViewer ? "Unlike" : "Like"}
            disabled={likeBusy || post.likedByViewer === undefined}
            onClick={() => void toggleLike()}
            className={[
              "inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold transition-colors disabled:opacity-40",
              post.likedByViewer
                ? "text-[var(--z-accent)]"
                : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
            ].join(" ")}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill={post.likedByViewer ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M12 21s-6.5-4.35-9.33-8.1C.8 10.2 1.24 6.7 4.05 5.05A4.6 4.6 0 0 1 12 6.2a4.6 4.6 0 0 1 7.95-1.15c2.81 1.65 3.25 5.15 1.38 7.85C18.5 16.65 12 21 12 21z" />
            </svg>
            {typeof post.likesCount === "number"
              ? post.likesCount.toLocaleString()
              : "Like"}
          </button>
          <button
            type="button"
            aria-label="Comments"
            onClick={() => void loadComments()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v6A2.5 2.5 0 0 1 16.5 16H11l-4 3v-3H7.5A2.5 2.5 0 0 1 5 13.5v-6z"
              />
            </svg>
            {typeof post.commentsCount === "number" && post.commentsCount > 0
              ? post.commentsCount
              : "Comment"}
          </button>
          <button
            type="button"
            aria-label="Share"
            onClick={() => setShareOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v12m0-12 4 4m-4-4-4 4"
              />
            </svg>
            Share
          </button>
          <button
            type="button"
            aria-label={post.savedByViewer ? "Unsave" : "Save"}
            disabled={saveBusy || post.savedByViewer === undefined}
            onClick={() => void toggleSave()}
            className={[
              "ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-40",
              post.savedByViewer
                ? "text-[var(--z-accent)]"
                : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
            ].join(" ")}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill={post.savedByViewer ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
            </svg>
          </button>
        </div>

        {typeof post.commentsCount === "number" && post.commentsCount > 0 ? (
          <button
            type="button"
            onClick={() => void loadComments()}
            className="text-sm text-[var(--z-muted)] hover:text-[var(--z-text)]"
          >
            View all {post.commentsCount} comments
          </button>
        ) : null}

        {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

        {showComments ? (
          <div className="space-y-3 border-t border-[var(--z-border)] pt-3">
            {comments === null ? (
              <p className="text-sm text-[var(--z-muted)]">Loading comments…</p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-[var(--z-muted)]">No comments yet.</p>
            ) : (
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {comments.map((c) => renderComment(c))}
              </ul>
            )}
            {replyTo ? (
              <p className="flex items-center gap-2 text-xs text-[var(--z-muted)]">
                Replying to @{replyTo.author.username}
                <button
                  type="button"
                  className="text-[var(--z-accent)]"
                  onClick={() => setReplyTo(null)}
                >
                  Cancel
                </button>
              </p>
            ) : null}
            <form onSubmit={submitComment} className="flex items-center gap-2">
              <button
                type="button"
                className="text-lg"
                aria-label="Emoji"
                onClick={() => setShowEmoji((v) => !v)}
              >
                🙂
              </button>
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                maxLength={2200}
                placeholder={
                  replyTo
                    ? `Reply to @${replyTo.author.username}…`
                    : "Add a comment…"
                }
                className="h-9 flex-1 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm outline-none focus:border-[var(--z-accent)] focus:ring-2 focus:ring-[var(--z-ring)]"
              />
              <Button type="submit" disabled={commentBusy || !commentText.trim()}>
                Post
              </Button>
            </form>
            {showEmoji ? (
              <div className="flex flex-wrap gap-1">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="rounded px-1.5 text-lg hover:bg-[var(--z-hover)]"
                    onClick={() => {
                      setCommentText((t) => t + e);
                      setShowEmoji(false);
                    }}
                  >
                    {e}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <SharePostModal
        open={shareOpen}
        postId={post.id}
        onClose={() => setShareOpen(false)}
      />
    </article>
  );
}
