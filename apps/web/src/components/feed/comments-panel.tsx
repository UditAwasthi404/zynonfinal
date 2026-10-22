"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { toast } from "@/components/ui/toaster";
import {
  CacheTTL,
  cachePeek,
  cacheSet,
  cachedQuery,
} from "@/lib/query-cache";
import type { CommentItem, PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { UserRowSkeleton } from "@/components/ui/skeleton";
import { MentionInput } from "@/components/compose/mention-input";
import {
  countCommentTree,
  insertCommentReply,
  patchCommentLike,
  removeCommentFromTree,
} from "./comment-tree";
import { CommentThread } from "./comment-thread";

/** Instagram-style quick reactions, always visible above the composer. */
const QUICK_EMOJIS = ["❤️", "🙌", "🔥", "👏", "😢", "😍", "😮", "😂"];

function commentsKey(postId: string) {
  return `comments:${postId}`;
}

/**
 * Comments list + composer. Used by the comments modal / phone sheet and
 * inline on the desktop post page. Loads when `active` turns true.
 */
export function CommentsPanel({
  active,
  post,
  onCountChange,
  autoFocus,
}: {
  active: boolean;
  post: PostItem;
  onCountChange?: (count: number) => void;
  autoFocus?: boolean;
}) {
  const { user } = useAuth();
  const t = useT();
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CommentItem | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const isPostOwner = Boolean(post.isOwn || (user && post.author?.username === user.username));

  /** Optimistically move the comment to the top (or back), roll back on error. */
  async function togglePin(c: CommentItem) {
    const prev = comments;
    const pinning = !c.isPinned;
    setComments((list) => {
      if (!list) return list;
      const cleared = list.map((x) => ({ ...x, isPinned: false }));
      if (!pinning) {
        return [...cleared].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
      }
      const target = cleared.find((x) => x.id === c.id);
      return target ? [{ ...target, isPinned: true }, ...cleared.filter((x) => x.id !== c.id)] : cleared;
    });
    try {
      if (pinning) await api.pinComment(post.id, c.id);
      else await api.unpinComment(post.id);
      toast.success(pinning ? t("Comment pinned") : t("Comment unpinned"));
    } catch {
      setComments(prev);
      toast.error(t("Couldn’t update the pinned comment"));
    }
  }

  useEffect(() => {
    if (!active) return;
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
            err instanceof ApiError ? err.message : t("Could not load comments"),
          );
          setComments([]);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, post.id]);

  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  useEffect(() => {
    if (active && autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [active, autoFocus]);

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
        err instanceof ApiError ? err.message : t("Could not post comment"),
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
        err instanceof ApiError ? err.message : t("Could not delete comment"),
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

  const confirm = (
    <ConfirmDialog
      open={confirmDelete !== null}
      title={t("Delete comment?")}
      description={t("This can't be undone.")}
      confirmLabel={t("Delete")}
      tone="danger"
      onConfirm={() => {
        if (confirmDelete) void remove(confirmDelete);
        setConfirmDelete(null);
      }}
      onCancel={() => setConfirmDelete(null)}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        {comments === null ? (
          <UserRowSkeleton count={4} />
        ) : comments.length === 0 ? (
          <EmptyState
            icon={<EmptyIcon name="chat" />}
            title={t("No comments yet")}
            description={t("Start the conversation.")}
          />
        ) : (
          <CommentThread
            comments={comments}
            onReply={(c) => setReplyTo(c)}
            onDelete={(c) => setConfirmDelete(c)}
            onToggleLike={(c) => void toggleLike(c)}
            onTogglePin={isPostOwner ? (c) => void togglePin(c) : undefined}
          />
        )}
      </div>

      <div className="shrink-0 border-t border-[var(--z-border)] px-4 py-3 sm:px-5">
        {replyTo ? (
          <p className="mb-2 flex w-fit items-center gap-2 rounded-full bg-[var(--z-surface-soft)] py-1 pl-3 pr-1 text-[12px] text-[var(--z-muted)]">
            {t("Replying to")} <span className="font-semibold text-[var(--z-text)]">@{replyTo.author.username}</span>
            <button
              type="button"
              className="rounded-full px-2 py-0.5 font-semibold text-[var(--z-text)] hover:bg-[var(--z-hover)]"
              onClick={() => setReplyTo(null)}
            >
              {t("Cancel")}
            </button>
          </p>
        ) : null}
        {error ? (
          <p className="mb-2 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}
        <div
          className="mb-2 flex justify-between gap-1"
          role="group"
          aria-label={t("Quick emoji")}
        >
          {QUICK_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className="rounded-full px-1.5 py-0.5 text-xl leading-none transition-transform hover:scale-110 active:scale-95 motion-reduce:transform-none"
              onClick={() => {
                setText((prev) => prev + e);
                inputRef.current?.focus();
              }}
            >
              {e}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="flex items-center gap-2">
          <MentionInput
            inputRef={inputRef}
            value={text}
            onChange={setText}
            maxLength={2200}
            placeholder={
              replyTo
                ? `Reply to @${replyTo.author.username}…`
                : t("Add a comment… (@ to tag)")
            }
          />
          <Button type="submit" size="sm" className="h-11" disabled={!text.trim() || !user}>
            {t("Post")}
          </Button>
        </form>
      </div>
      {confirm}
    </div>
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
