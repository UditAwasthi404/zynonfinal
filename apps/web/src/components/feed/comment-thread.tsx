"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useState } from "react";
import type { CommentItem } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { formatPostTime } from "./comment-tree";
import { useContextMenu, type ContextMenuItem } from "@/components/ui/context-menu";
import { toast } from "@/components/ui/toaster";

/** Visual nest depth cap — deeper replies stay indented at this level. */
const MAX_INDENT_DEPTH = 3;

export function CommentThread({
  comments,
  depth = 0,
  onReply,
  onDelete,
  onToggleLike,
  onTogglePin,
}: {
  comments: CommentItem[];
  depth?: number;
  onReply: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => void;
  onToggleLike?: (comment: CommentItem) => void;
  /** Post author only: pin/unpin a top-level comment. */
  onTogglePin?: (comment: CommentItem) => void;
}) {
  return (
    <ul
      className={[
        "min-w-0 space-y-4",
        depth === 0 ? "" : "mt-3 space-y-3 border-l border-[var(--z-border)] pl-3 sm:pl-3.5",
      ].join(" ")}
    >
      {comments.map((c) => (
        <CommentRow
          key={c.id}
          comment={c}
          depth={depth}
          onReply={onReply}
          onDelete={onDelete}
          onToggleLike={onToggleLike}
          onTogglePin={depth === 0 ? onTogglePin : undefined}
        />
      ))}
    </ul>
  );
}

function CommentRow({
  comment,
  depth,
  onReply,
  onDelete,
  onToggleLike,
  onTogglePin,
}: {
  comment: CommentItem;
  depth: number;
  onReply: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => void;
  onToggleLike?: (comment: CommentItem) => void;
  onTogglePin?: (comment: CommentItem) => void;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(depth < 2);
  const replies = comment.replies ?? [];
  const nestNext = depth < MAX_INDENT_DEPTH;
  const pending = comment.id.startsWith("tmp-");
  const menu = useContextMenu(() =>
    pending
      ? []
      : ([
          { label: t("Reply"), onSelect: () => onReply(comment) },
          ...(onToggleLike
            ? [{ label: comment.likedByViewer ? t("Unlike") : t("Like"), onSelect: () => onToggleLike(comment) }]
            : []),
          {
            label: t("Copy text"),
            onSelect: () => {
              void navigator.clipboard
                ?.writeText(comment.text)
                .then(() => toast.message(t("Copied"), 1500))
                .catch(() => undefined);
            },
          },
          ...(onTogglePin
            ? [{ label: comment.isPinned ? t("Unpin") : t("Pin to top"), onSelect: () => onTogglePin(comment) }]
            : []),
          ...(comment.isOwn
            ? (["separator", { label: t("Delete"), danger: true, onSelect: () => onDelete(comment) }] as ContextMenuItem[])
            : []),
        ] as ContextMenuItem[]),
  );

  return (
    <li
      className={["min-w-0 transition-opacity", pending ? "opacity-60" : ""].join(" ")}
      aria-busy={pending || undefined}
    >
      {menu.element}
      <div className="flex min-w-0 gap-2.5" {...menu.bind}>
        <Link
          href={`/${comment.author.username}`}
          className="shrink-0 pt-0.5"
        >
          <Avatar
            src={comment.author.avatarUrl}
            name={comment.author.fullName || comment.author.username}
            size="sm"
            className="!h-8 !w-8"
          />
        </Link>
        <div className="min-w-0 flex-1 overflow-hidden">
          {comment.isPinned ? (
            <p className="mb-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--z-muted)]">
              <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor" aria-hidden><path d="M16 3a1 1 0 0 1 .7 1.7L15 6.4v4.2l2.7 2.7a1 1 0 0 1-.7 1.7h-4v6l-1 1-1-1v-6H7a1 1 0 0 1-.7-1.7L9 10.6V6.4L7.3 4.7A1 1 0 0 1 8 3h8Z" /></svg>
              {t("Pinned by author")}
            </p>
          ) : null}
          <p className="text-sm leading-snug break-words">
            <Link
              href={`/${comment.author.username}`}
              className="mr-1.5 font-semibold hover:underline"
            >
              {comment.author.username}
            </Link>
            <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {comment.text}
            </span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-[var(--z-muted)]">
            <time dateTime={comment.createdAt}>
              {formatPostTime(comment.createdAt)}
            </time>
            {typeof comment.likesCount === "number" &&
            comment.likesCount > 0 ? (
              <span>
                {comment.likesCount} like{comment.likesCount === 1 ? "" : "s"}
              </span>
            ) : null}
            {depth < 7 && !pending ? (
              <button
                type="button"
                className="hover:text-[var(--z-text)]"
                onClick={() => onReply(comment)}
              >
                {t("Reply")}
              </button>
            ) : null}
            {onTogglePin && !pending ? (
              <button
                type="button"
                className="hover:text-[var(--z-text)]"
                onClick={() => onTogglePin(comment)}
              >
                {comment.isPinned ? t("Unpin") : t("Pin")}
              </button>
            ) : null}
            {comment.isOwn && !pending ? (
              <button
                type="button"
                className="hover:text-[var(--z-danger)]"
                onClick={() => onDelete(comment)}
              >
                {t("Delete")}
              </button>
            ) : null}
            {pending ? <span className="font-normal">Posting…</span> : null}
          </div>

          {replies.length > 0 ? (
            <div className="mt-2 min-w-0">
              <button
                type="button"
                className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
                onClick={() => setExpanded((v) => !v)}
              >
                <span className="h-px w-6 bg-[var(--z-border)]" aria-hidden />
                {expanded
                  ? t("Hide replies")
                  : `View replies (${replies.length})`}
              </button>
              {expanded ? (
                nestNext ? (
                  <CommentThread
                    comments={replies}
                    depth={depth + 1}
                    onReply={onReply}
                    onDelete={onDelete}
                    onToggleLike={onToggleLike}
                  />
                ) : (
                  /* Cap indent: keep deeper replies in the same column */
                  <ul className="mt-3 min-w-0 space-y-3">
                    {replies.map((r) => (
                      <CommentRow
                        key={r.id}
                        comment={r}
                        depth={depth}
                        onReply={onReply}
                        onDelete={onDelete}
                        onToggleLike={onToggleLike}
                      />
                    ))}
                  </ul>
                )
              ) : null}
            </div>
          ) : null}
        </div>
        {onToggleLike && !pending ? (
          <button
            type="button"
            className={[
              "shrink-0 self-start p-1 pt-1.5 transition-transform active:scale-90 motion-reduce:transform-none",
              comment.likedByViewer
                ? "text-[var(--z-like)]"
                : "text-[var(--z-muted)] hover:text-[var(--z-text)]",
            ].join(" ")}
            aria-label={comment.likedByViewer ? t("Unlike comment") : t("Like comment")}
            aria-pressed={Boolean(comment.likedByViewer)}
            onClick={() => onToggleLike(comment)}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill={comment.likedByViewer ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />
            </svg>
          </button>
        ) : null}
      </div>
    </li>
  );
}
