"use client";

import Link from "next/link";
import { useState } from "react";
import type { CommentItem } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { formatPostTime } from "./comment-tree";

export function CommentThread({
  comments,
  depth = 0,
  onReply,
  onDelete,
}: {
  comments: CommentItem[];
  depth?: number;
  onReply: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => void;
}) {
  return (
    <ul className={depth === 0 ? "space-y-4" : "mt-3 space-y-3"}>
      {comments.map((c) => (
        <CommentRow
          key={c.id}
          comment={c}
          depth={depth}
          onReply={onReply}
          onDelete={onDelete}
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
}: {
  comment: CommentItem;
  depth: number;
  onReply: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => void;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const replies = comment.replies ?? [];
  const indent = Math.min(depth, 4);

  return (
    <li style={{ marginLeft: indent ? indent * 12 : 0 }}>
      <div className="flex gap-2.5">
        <Link href={`/${comment.author.username}`} className="shrink-0 pt-0.5">
          <Avatar
            src={comment.author.avatarUrl}
            name={comment.author.fullName || comment.author.username}
            size="sm"
            className="!h-8 !w-8"
          />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm leading-snug">
            <Link
              href={`/${comment.author.username}`}
              className="mr-1.5 font-semibold hover:underline"
            >
              {comment.author.username}
            </Link>
            <span className="whitespace-pre-wrap break-words">
              {comment.text}
            </span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-[var(--z-muted)]">
            <time dateTime={comment.createdAt}>
              {formatPostTime(comment.createdAt)}
            </time>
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
            <div className="mt-2">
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
                <CommentThread
                  comments={replies}
                  depth={depth + 1}
                  onReply={onReply}
                  onDelete={onDelete}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}
