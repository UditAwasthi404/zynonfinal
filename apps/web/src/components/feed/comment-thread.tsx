"use client";

import Link from "next/link";
import { useState } from "react";
import type { CommentItem } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { formatPostTime } from "./comment-tree";

/** Visual nest depth cap — deeper replies stay indented at this level. */
const MAX_INDENT_DEPTH = 3;

export function CommentThread({
  comments,
  depth = 0,
  onReply,
  onDelete,
  onToggleLike,
}: {
  comments: CommentItem[];
  depth?: number;
  onReply: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => void;
  onToggleLike?: (comment: CommentItem) => void;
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
}: {
  comment: CommentItem;
  depth: number;
  onReply: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => void;
  onToggleLike?: (comment: CommentItem) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const replies = comment.replies ?? [];
  const nestNext = depth < MAX_INDENT_DEPTH;

  return (
    <li className="min-w-0">
      <div className="flex min-w-0 gap-2.5">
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
            {onToggleLike ? (
              <button
                type="button"
                className={[
                  "hover:text-[var(--z-text)]",
                  comment.likedByViewer ? "text-[var(--z-accent)]" : "",
                ].join(" ")}
                onClick={() => onToggleLike(comment)}
              >
                {comment.likedByViewer ? "Liked" : "Like"}
                {typeof comment.likesCount === "number" &&
                comment.likesCount > 0
                  ? ` · ${comment.likesCount}`
                  : ""}
              </button>
            ) : null}
            {depth < 7 ? (
              <button
                type="button"
                className="hover:text-[var(--z-text)]"
                onClick={() => onReply(comment)}
              >
                Reply
              </button>
            ) : null}
            {comment.isOwn ? (
              <button
                type="button"
                className="hover:text-[var(--z-danger)]"
                onClick={() => onDelete(comment)}
              >
                Delete
              </button>
            ) : null}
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
                  ? "Hide replies"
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
      </div>
    </li>
  );
}
