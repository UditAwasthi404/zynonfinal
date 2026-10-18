"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api";
import { patchPostInFeeds } from "@/lib/feed-cache";
import { patchCachedPost } from "@/lib/optimistic-cache";
import { enqueueMutation } from "@/lib/offline-mutation-queue";
import { postPath } from "@/lib/post-url";
import { createIdempotencyKey } from "@zynon/shared";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { toast } from "@/components/ui/toaster";
import { MediaFrame } from "@/components/media/media-frame";
import { Avatar } from "@/components/profile/avatar";
import { formatPostTime } from "./comment-tree";
import { CommentsModal } from "./comments-modal";
import { PostLikersModal } from "./likers-modal";
import {
  BookmarkIcon,
  CommentIcon,
  HeartIcon,
  ShareIcon,
} from "./post-icons";
import { PostMenu } from "./post-menu";
import { SharePostModal } from "./share-post-modal";

function feedReasonLabel(post: PostItem, viewerId?: string): string | null {
  if (post.isOwn || (viewerId && post.author?.id === viewerId)) return null;
  if (post.fromFavorite) return "Prioritized from Favorites";
  if (!post.rankReason) return null;
  if (post.rankReason === "From following") return null;
  if (post.rankReason.toLowerCase().includes("suggested")) {
    return "Suggested for you";
  }
  return post.rankReason;
}

function renderCaptionWithTags(text: string) {
  const parts = text.split(/(#[A-Za-z0-9_]{1,50})/g);
  return parts.map((part, i) => {
    if (/^#[A-Za-z0-9_]{1,50}$/.test(part)) {
      const name = part.slice(1);
      return (
        <Link
          key={`${name}-${i}`}
          href={`/tag/${encodeURIComponent(name)}`}
          className="font-medium text-[var(--z-accent)] hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </Link>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function FeedPostCard({
  post: initial,
  onUpdated,
  onRemoved,
}: {
  post: PostItem;
  onUpdated?: (post: PostItem) => void;
  onRemoved?: (postId: string) => void;
}) {
  const [post, setPost] = useState(initial);
  const [likeBusy, setLikeBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likersOpen, setLikersOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [slide, setSlide] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const lastTap = useRef(0);
  const likeLock = useRef(false);
  const queryClient = useQueryClient();
  const { user: me } = useAuth();

  const slides =
    post.media?.length && post.media.length > 0
      ? post.media
      : [
          {
            url: post.imageUrl,
            mediaType: post.mediaType ?? "IMAGE",
            sortOrder: 0,
          },
        ];
  const active = slides[Math.min(slide, slides.length - 1)] ?? slides[0]!;

  const author = post.author;
  const captionLong = (post.caption?.length ?? 0) > 125;
  const captionText =
    post.caption && captionLong && !captionExpanded
      ? `${post.caption.slice(0, 125).trimEnd()}…`
      : post.caption;

  const sync = useCallback(
    (next: PostItem) => {
      setPost(next);
      onUpdated?.(next);
      patchCachedPost(next.id, next);
      patchPostInFeeds(queryClient, next.id, next);
    },
    [onUpdated, queryClient],
  );

  async function toggleLike(forceLike?: boolean) {
    if (post.likedByViewer === undefined) return;
    const nextLiked = forceLike === true ? true : !post.likedByViewer;
    if (forceLike && post.likedByViewer) return;
    if (likeLock.current || likeBusy) return;
    likeLock.current = true;

    setLikeBusy(true);
    setError(null);
    const prev = post;
    const optimistic: PostItem = {
      ...post,
      likedByViewer: nextLiked,
      likesCount: Math.max(
        0,
        (post.likesCount ?? 0) +
          (nextLiked === post.likedByViewer ? 0 : nextLiked ? 1 : -1),
      ),
    };
    sync(optimistic);
    const idempotencyKey = createIdempotencyKey("like");
    const path = `/posts/${encodeURIComponent(post.id)}/like`;
    const method = nextLiked ? "POST" : "DELETE";
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueMutation({
          label: nextLiked ? "like" : "unlike",
          idempotencyKey,
          request: { path, method },
        });
        return;
      }
      const res = nextLiked
        ? await api.likePost(post.id)
        : await api.unlikePost(post.id);
      sync({
        ...optimistic,
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      });
    } catch (err) {
      if (
        typeof navigator !== "undefined" &&
        !navigator.onLine &&
        err instanceof TypeError
      ) {
        await enqueueMutation({
          label: nextLiked ? "like" : "unlike",
          idempotencyKey,
          request: { path, method },
        });
        return;
      }
      sync(prev);
      toast.error("Couldn't like. Try again.");
    } finally {
      setLikeBusy(false);
      window.setTimeout(() => {
        likeLock.current = false;
      }, 280);
    }
  }

  async function toggleSave() {
    if (post.savedByViewer === undefined) return;
    if (saveBusy) return;
    setSaveBusy(true);
    setError(null);
    const prev = post;
    const nextSaved = !post.savedByViewer;
    sync({ ...post, savedByViewer: nextSaved });
    try {
      if (nextSaved) await api.savePost(post.id);
      else await api.unsavePost(post.id);
    } catch (err) {
      sync(prev);
      setError(err instanceof ApiError ? err.message : "Could not update save");
    } finally {
      setSaveBusy(false);
    }
  }

  function likeFromGesture(forceLike?: boolean) {
    if (likeLock.current) return;
    void toggleLike(forceLike);
  }

  function onMediaDoubleIntent() {
    const now = Date.now();
    if (now - lastTap.current < 320) {
      setHeartBurst(true);
      window.setTimeout(() => setHeartBurst(false), 700);
      likeFromGesture(true);
      lastTap.current = 0;
      return;
    }
    lastTap.current = now;
  }

  const reason = feedReasonLabel(post, me?.id);

  return (
    <article className="z-moment overflow-visible">
      <header className="relative z-10 flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
        {author ? (
          <Link
            href={`/${author.username}`}
            className="flex min-w-0 flex-1 items-center gap-2.5"
          >
            <Avatar
              src={author.avatarUrl}
              name={author.fullName || author.username}
              size="sm"
              className="!h-9 !w-9 ring-1 ring-[var(--z-border)]"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">
                {author.username}
              </p>
              <p className="truncate text-[12px] leading-tight text-[var(--z-muted)]">
                {reason ? (
                  <span className="mr-1.5" title="Why you’re seeing this">
                    {reason} ·{" "}
                  </span>
                ) : null}
                {post.location ? (
                  <span className="mr-1.5">{post.location} · </span>
                ) : null}
                <time dateTime={post.createdAt}>
                  {formatPostTime(post.createdAt)}
                </time>
              </p>
            </div>
          </Link>
        ) : (
          <p className="flex-1 text-sm font-semibold">Post</p>
        )}
        <PostMenu
          post={post}
          onDeleted={() => onRemoved?.(post.id)}
          onArchived={() => onRemoved?.(post.id)}
          onShare={() => setShareOpen(true)}
          onUpdated={(next) => sync(next)}
        />
      </header>

      <div
        className="z-moment-media relative overflow-hidden select-none"
        onDoubleClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setHeartBurst(true);
          window.setTimeout(() => setHeartBurst(false), 700);
          likeFromGesture(true);
        }}
        onClick={onMediaDoubleIntent}
      >
        <MediaFrame
          src={active.url}
          mediaType={active.mediaType}
          alt={post.altText ?? post.caption ?? "Post"}
          mode="feed"
          autoPlay={active.mediaType === "VIDEO"}
          muted
          loop
          controls={active.mediaType === "VIDEO"}
        />
        {slides.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous"
              className="absolute left-2 top-1/2 z-[5] -translate-y-1/2 rounded-full bg-black/45 px-2 py-1 text-sm text-white disabled:opacity-30"
              disabled={slide <= 0}
              onClick={(e) => {
                e.stopPropagation();
                setSlide((s) => Math.max(0, s - 1));
              }}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next"
              className="absolute right-2 top-1/2 z-[5] -translate-y-1/2 rounded-full bg-black/45 px-2 py-1 text-sm text-white disabled:opacity-30"
              disabled={slide >= slides.length - 1}
              onClick={(e) => {
                e.stopPropagation();
                setSlide((s) => Math.min(slides.length - 1, s + 1));
              }}
            >
              ›
            </button>
            <div className="absolute bottom-3 left-0 right-0 z-[5] flex justify-center gap-1">
              {slides.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 w-1.5 rounded-full ${
                    i === slide ? "bg-white" : "bg-white/45"
                  }`}
                />
              ))}
            </div>
          </>
        ) : null}
        {heartBurst ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="z-heart-burst text-white drop-shadow-lg">
              <HeartIcon filled size={80} />
            </span>
          </div>
        ) : null}
      </div>

      <div className="px-3 pb-3 pt-2 sm:px-4">
        <div className="flex items-center gap-1">
          <ActionButton
            label={post.likedByViewer ? "Unlike" : "Like"}
            disabled={post.likedByViewer === undefined}
            liked={Boolean(post.likedByViewer)}
            onClick={() => likeFromGesture()}
          >
            <HeartIcon filled={Boolean(post.likedByViewer)} />
          </ActionButton>
          <ActionButton
            label="Comment"
            onClick={() => setCommentsOpen(true)}
          >
            <CommentIcon />
          </ActionButton>
          <ActionButton label="Share" onClick={() => setShareOpen(true)}>
            <ShareIcon />
          </ActionButton>
          <ActionButton
            label={post.savedByViewer ? "Unsave" : "Save"}
            className="ml-auto"
            disabled={post.savedByViewer === undefined}
            active={Boolean(post.savedByViewer)}
            onClick={() => void toggleSave()}
          >
            <BookmarkIcon filled={Boolean(post.savedByViewer)} />
          </ActionButton>
        </div>

        {typeof post.likesCount === "number" ? (
          <button
            type="button"
            className="mt-1 px-1 text-sm font-semibold tabular-nums hover:underline"
            onClick={() => {
              if (post.likesCount && post.likesCount > 0) setLikersOpen(true);
            }}
          >
            {post.likesCount.toLocaleString()}{" "}
            {post.likesCount === 1 ? "like" : "likes"}
          </button>
        ) : null}

        {post.taggedUsers && post.taggedUsers.length > 0 ? (
          <p className="mt-1.5 px-1 text-xs text-[var(--z-muted)]">
            with{" "}
            {post.taggedUsers.map((u, i) => (
              <span key={u.id}>
                {i > 0 ? ", " : null}
                <Link
                  href={`/${u.username}`}
                  className="font-semibold text-[var(--z-text)] hover:underline"
                >
                  {u.username}
                </Link>
              </span>
            ))}
          </p>
        ) : null}

        {post.caption ? (
          <p className="mt-1.5 px-1 text-sm leading-relaxed">
            {author ? (
              <Link
                href={`/${author.username}`}
                className="mr-1.5 font-semibold hover:underline"
              >
                {author.username}
              </Link>
            ) : null}
            <span className="whitespace-pre-wrap break-words">
              {renderCaptionWithTags(captionText ?? "")}
            </span>
            {captionLong ? (
              <button
                type="button"
                className="ml-1 font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
                onClick={() => setCaptionExpanded((v) => !v)}
              >
                {captionExpanded ? "less" : "more"}
              </button>
            ) : null}
          </p>
        ) : null}

        {typeof post.commentsCount === "number" && post.commentsCount > 0 ? (
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className="mt-1.5 px-1 text-sm text-[var(--z-muted)] hover:text-[var(--z-text)]"
          >
            View all {post.commentsCount} comments
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setCommentsOpen(true)}
          className="mt-2 flex w-full items-center gap-2 rounded-full border border-[var(--z-border)] bg-[var(--z-bg)] px-2.5 py-1.5 text-left transition-colors hover:border-[var(--z-accent)]/40"
        >
          {me ? (
            <Avatar
              src={me.avatarUrl}
              name={me.fullName || me.username}
              size="sm"
              className="!h-7 !w-7"
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate text-sm text-[var(--z-muted)]">
            Add a comment as @{me?.username ?? "you"}…
          </span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--z-muted)]" aria-hidden>
            ›
          </span>
        </button>

        <Link
          href={postPath(post.id)}
          className="mt-1.5 block px-1 text-[12px] text-[var(--z-muted)] hover:underline"
        >
          <time dateTime={post.createdAt}>{formatPostTime(post.createdAt)}</time>
        </Link>

        {error ? (
          <p className="mt-2 px-1 text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}
      </div>

      <CommentsModal
        open={commentsOpen}
        post={post}
        onClose={() => setCommentsOpen(false)}
        onCountChange={(count) => {
          setPost((prev) => {
            const next = { ...prev, commentsCount: count };
            onUpdated?.(next);
            return next;
          });
        }}
      />
      <PostLikersModal
        open={likersOpen}
        postId={post.id}
        onClose={() => setLikersOpen(false)}
      />
      <SharePostModal
        open={shareOpen}
        postId={post.id}
        onClose={() => setShareOpen(false)}
      />
    </article>
  );
}

function ActionButton({
  children,
  label,
  onClick,
  disabled,
  active,
  liked,
  className,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  liked?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={[
        "inline-flex h-11 w-11 items-center justify-center rounded-full transition-[transform,opacity] duration-[var(--z-dur-press)] active:scale-[0.97] active:opacity-90 disabled:opacity-40",
        liked
          ? "text-[var(--z-like)]"
          : active
            ? "text-[var(--z-accent)]"
            : "text-[var(--z-text)] hover:opacity-70",
        className ?? "",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
