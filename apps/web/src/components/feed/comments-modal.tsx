"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import {
  CacheTTL,
  cachePeek,
  cacheSet,
  cachedQuery,
} from "@/lib/query-cache";
import type { CommentItem, PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { MediaFrame } from "@/components/media/media-frame";
import { Modal } from "@/components/profile/modal";
import { Button } from "@/components/ui/button";
import { MentionInput } from "@/components/compose/mention-input";
import {
  countCommentTree,
  insertCommentReply,
  patchCommentLike,
  removeCommentFromTree,
} from "./comment-tree";
import { CommentThread } from "./comment-thread";

const EMOJIS = ["😀", "😂", "❤️", "🔥", "👍", "👏", "🎉", "😍", "😢", "😮"];

function commentsKey(postId: string) {
  return `comments:${postId}`;
}

export function CommentsModal({
  open,
  post,
  onClose,
  onCountChange,
}: {
  open: boolean;
  post: PostItem;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}) {
  const { user } = useAuth();
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (!open) return;
    const key = commentsKey(post.id);
    const warm = cachePeek<CommentItem[]>(key);
    setComments(warm ?? null);
    setReplyTo(null);
    setText("");
    setError(null);
    if (warm) onCountChange?.(countCommentTree(warm));

    void cachedQuery(key, () => api.listComments(post.id), {
      ttlMs: CacheTTL.comments,
      staleWhileRevalidate: true,
    })
      .then((list) => {
        setComments(list);
        onCountChange?.(countCommentTree(list));
      })
      .catch((err) => {
        if (!warm) {
          setError(
            err instanceof ApiError ? err.message : "Could not load comments",
          );
          setComments([]);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, post.id]);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  function persist(next: CommentItem[]) {
    cacheSet(commentsKey(post.id), next, CacheTTL.comments);
    onCountChange?.(countCommentTree(next));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending.current || !user) return;
    sending.current = true;
    setError(null);

    const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: CommentItem = {
      id: tempId,
      text: value,
      createdAt: new Date().toISOString(),
      parentId: replyTo?.id ?? null,
      author: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
      },
      isOwn: true,
      replies: [],
    };

    const parentId = replyTo?.id;
    setComments((prev) => {
      const list = prev ?? [];
      const next = parentId
        ? insertCommentReply(list, parentId, optimistic)
        : [...list, optimistic];
      persist(next);
      return next;
    });
    setText("");
    setReplyTo(null);
    setShowEmoji(false);

    try {
      const created = await api.createComment(post.id, value, parentId);
      setComments((prev) => {
        if (!prev) return prev;
        const replaced = replaceTemp(prev, tempId, created);
        persist(replaced);
        return replaced;
      });
    } catch (err) {
      setComments((prev) => {
        if (!prev) return prev;
        const next = removeCommentFromTree(prev, tempId);
        persist(next);
        return next;
      });
      setError(
        err instanceof ApiError ? err.message : "Could not post comment",
      );
    } finally {
      sending.current = false;
    }
  }

  async function remove(comment: CommentItem) {
    const snapshot = comments;
    setComments((prev) => {
      if (!prev) return prev;
      const next = removeCommentFromTree(prev, comment.id);
      persist(next);
      return next;
    });
    if (replyTo?.id === comment.id) setReplyTo(null);
    try {
      await api.deleteComment(post.id, comment.id);
    } catch (err) {
      if (snapshot) {
        setComments(snapshot);
        persist(snapshot);
      }
      setError(
        err instanceof ApiError ? err.message : "Could not delete comment",
      );
    }
  }

  async function toggleLike(comment: CommentItem) {
    const liked = Boolean(comment.likedByViewer);
    const prevCount = comment.likesCount ?? 0;
    const optimistic = liked ? prevCount - 1 : prevCount + 1;
    setComments((prev) => {
      if (!prev) return prev;
      const next = patchCommentLike(prev, comment.id, !liked, Math.max(0, optimistic));
      persist(next);
      return next;
    });
    try {
      const res = liked
        ? await api.unlikeComment(post.id, comment.id)
        : await api.likeComment(post.id, comment.id);
      setComments((prev) => {
        if (!prev) return prev;
        const next = patchCommentLike(
          prev,
          comment.id,
          res.liked,
          res.likesCount,
        );
        persist(next);
        return next;
      });
    } catch {
      setComments((prev) => {
        if (!prev) return prev;
        const next = patchCommentLike(prev, comment.id, liked, prevCount);
        persist(next);
        return next;
      });
    }
  }

  return (
    <Modal
      open={open}
      title="Comments"
      onClose={onClose}
      size="xl"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(180px,42%)_minmax(0,1fr)] lg:grid-rows-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,1fr)]">
        <div className="flex min-h-0 items-center justify-center overflow-hidden border-b border-[var(--z-border)] bg-black lg:border-b-0 lg:border-r">
          <MediaFrame
            src={post.imageUrl}
            mediaType={post.mediaType}
            alt={post.caption ?? "Post"}
            mode="feed"
            autoPlay={post.mediaType === "VIDEO"}
            muted
            loop
            controls={post.mediaType === "VIDEO"}
            className="max-h-full max-w-full object-contain"
          />
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
            {comments === null ? (
              <p className="text-sm text-[var(--z-muted)]">Loading comments…</p>
            ) : comments.length === 0 ? (
              <div className="flex h-full min-h-40 flex-col items-center justify-center text-center">
                <p className="font-display text-lg font-semibold">
                  No comments yet
                </p>
                <p className="mt-1 text-sm text-[var(--z-muted)]">
                  Start the conversation.
                </p>
              </div>
            ) : (
              <CommentThread
                comments={comments}
                onReply={(c) => {
                  setReplyTo(c);
                  setShowEmoji(false);
                }}
                onDelete={(c) => void remove(c)}
                onToggleLike={(c) => void toggleLike(c)}
              />
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--z-border)] px-4 py-3 sm:px-5">
            {replyTo ? (
              <p className="mb-2 flex items-center gap-2 text-xs text-[var(--z-muted)]">
                Replying to @{replyTo.author.username}
                <button
                  type="button"
                  className="font-semibold text-[var(--z-accent)]"
                  onClick={() => setReplyTo(null)}
                >
                  Cancel
                </button>
              </p>
            ) : null}
            {error ? (
              <p className="mb-2 text-sm text-[var(--z-danger)]">{error}</p>
            ) : null}
            <form onSubmit={submit} className="flex items-center gap-2">
              <button
                type="button"
                className="text-lg leading-none"
                aria-label="Emoji"
                onClick={() => setShowEmoji((v) => !v)}
              >
                🙂
              </button>
              <MentionInput
                inputRef={inputRef}
                value={text}
                onChange={setText}
                maxLength={2200}
                placeholder={
                  replyTo
                    ? `Reply to @${replyTo.author.username}…`
                    : "Add a comment… (@ to tag)"
                }
              />
              <Button type="submit" disabled={!text.trim() || !user}>
                Post
              </Button>
            </form>
            {showEmoji ? (
              <div className="mt-2 flex flex-wrap gap-1">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="rounded px-1.5 text-lg hover:bg-[var(--z-hover)]"
                    onClick={() => {
                      setText((t) => t + e);
                      setShowEmoji(false);
                      inputRef.current?.focus();
                    }}
                  >
                    {e}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function replaceTemp(
  list: CommentItem[],
  tempId: string,
  real: CommentItem,
): CommentItem[] {
  return list.map((c) => {
    if (c.id === tempId) return { ...real, replies: c.replies ?? [] };
    if (c.replies?.length) {
      return { ...c, replies: replaceTemp(c.replies, tempId, real) };
    }
    return c;
  });
}
