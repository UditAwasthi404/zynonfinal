"use client";

import { PostPollCard } from "@/components/feed/post-poll";
import { useT } from "@/lib/i18n";
import {
  LazyCommentsModal as CommentsModal,
  LazyPostLikersModal as PostLikersModal,
  LazySharePostModal as SharePostModal,
} from "@/components/lazy-modals";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { observeView } from "@/lib/view-tracker";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api";
import { patchPostInFeeds } from "@/lib/feed-cache";
import { patchCachedPost } from "@/lib/optimistic-cache";
import { enqueueMutation } from "@/lib/offline-mutation-queue";
import { createIdempotencyKey } from "@zynon/shared";
import type { PostItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { toast } from "@/components/ui/toaster";
import { useContextMenu } from "@/components/ui/context-menu";
import { postAbsoluteUrl, postPath } from "@/lib/post-url";
import { FeedMedia, postSlides } from "@/components/media/feed-media";
import { Avatar } from "@/components/profile/avatar";
import { formatPostTime } from "./comment-tree";
import {
  BookmarkIcon,
  CommentIcon,
  HeartIcon,
  ShareIcon,
} from "./post-icons";
import { PostMenu } from "./post-menu";
import { CommunityNoteBox } from "./community-notes";
import { SaveToCollectionSheet } from "@/components/saved/save-to-collection-sheet";
import { MusicIcon } from "@/components/ui/icons";
import { Link000, Link003 } from "@/components/ui/skiper-ui/skiper40";

function renderCaptionWithTags(text: string) {
  const parts = text.split(/(#[A-Za-z0-9_]{1,50})/g);
  return parts.map((part, i) => {
    if (/^#[A-Za-z0-9_]{1,50}$/.test(part)) {
      const name = part.slice(1);
      return (
        <Link003
          key={`${name}-${i}`}
          href={`/tag/${encodeURIComponent(name)}`}
          className="font-medium text-[var(--z-accent-text)]"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </Link003>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

/**
 * Instagram post widget:
 * header → media (double-tap like) → actions → likes → caption → comments → timestamp → comment field
 */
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
  const t = useT();
  const [likeBusy, setLikeBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likersOpen, setLikersOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [slide, setSlide] = useState(0);
  const lastTap = useRef(0);
  const cardRef = useRef<HTMLElement>(null);
  const trackId = post.isOwn ? null : post.id;
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !trackId) return;
    return observeView(el, trackId);
  }, [trackId]);
  const likeLock = useRef(false);
  const queryClient = useQueryClient();
  const { user: me } = useAuth();

  const slides = postSlides(post);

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
    const prev = post;
    const nextSaved = !post.savedByViewer;
    sync({ ...post, savedByViewer: nextSaved });
    try {
      if (nextSaved) {
        await api.savePost(post.id);
        toast.success(t("Saved"), {
          action: { label: t("Save to collection"), onClick: () => setCollectionOpen(true) },
        });
      } else await api.unsavePost(post.id);
    } catch (err) {
      sync(prev);
      toast.error(
        err instanceof ApiError ? err.message : "Couldn't save. Try again.",
      );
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

  const router = useRouter();
  const [collectionOpen, setCollectionOpen] = useState(false);
  const collabs = post.collaborators ?? [];
  const showSuggested =
    !post.isOwn &&
    post.rankReason &&
    post.rankReason.toLowerCase().includes("suggested");

  const menu = useContextMenu(() => {
    const a = post.author;
    return [
      { label: t("Open post"), onSelect: () => router.push(postPath(post.id)) },
      {
        label: t("Copy link"),
        onSelect: () => {
          void navigator.clipboard
            ?.writeText(postAbsoluteUrl(post.id, window.location.origin))
            .then(() => toast.message(t("Link copied"), 1800))
            .catch(() => toast.error(t("Couldn’t copy link")));
        },
      },
      { label: t("Share…"), onSelect: () => setShareOpen(true) },
      ...(post.caption?.trim()
        ? [
            {
              label: t("Copy caption"),
              onSelect: () => {
                void navigator.clipboard
                  ?.writeText(post.caption ?? "")
                  .then(() => toast.message(t("Caption copied"), 1600))
                  .catch(() => undefined);
              },
            },
          ]
        : []),
      { label: post.savedByViewer ? t("Remove from saved") : t("Save"), onSelect: () => void toggleSave() },
      { label: t("Comment"), onSelect: () => setCommentsOpen(true) },
      "separator",
      ...(a
        ? [
            { label: t("Go to @{u}", { u: a.username }), onSelect: () => router.push(`/${a.username}`) },
            ...(!post.isOwn
              ? [
                  {
                    label: t("Mute @{u}’s posts", { u: a.username }),
                    danger: true,
                    onSelect: () => {
                      void api
                        .muteUser(a.username, { mutePosts: true })
                        .then(() => {
                          toast.message(t("You won’t see @{u}’s posts in your feed", { u: a.username }), 2600);
                          onRemoved?.(post.id);
                        })
                        .catch(() => toast.error(t("Couldn’t mute")));
                    },
                  },
                ]
              : []),
          ]
        : []),
    ];
  });

  return (
    <article ref={cardRef} className="z-moment" {...menu.bind}>
      {menu.element}
      <header className="flex items-center justify-between gap-3 bg-[color-mix(in_srgb,var(--z-surface)_40%,transparent)] px-4 py-3">
        {author ? (
          <Link
            href={`/${author.username}`}
            className="flex min-w-0 flex-1 items-center gap-3 one-press"
          >
            <span className="z-aurora-ring relative shrink-0">
              <span className="z-aurora-ring-inner">
                <Avatar
                  src={author.avatarUrl}
                  name={author.fullName || author.username}
                  size="sm"
                  className="!h-10 !w-10"
                />
              </span>
              {collabs[0] ? (
                <span className="absolute -bottom-1 -right-1 rounded-full ring-2 ring-[var(--z-surface)]">
                  <Avatar
                    src={collabs[0].avatarUrl}
                    name={collabs[0].fullName || collabs[0].username}
                    size="sm"
                    className="!h-5 !w-5 !text-[8px]"
                  />
                </span>
              ) : null}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-[12px] font-bold leading-tight">
                  <span className="hover:text-[var(--z-accent-text)]">{author.username}</span>
                  {collabs.length ? (
                    <>
                      <span className="font-normal text-[var(--z-muted)]"> and </span>
                      {collabs.length === 1 ? (
                        <span
                          role="link"
                          tabIndex={0}
                          className="hover:text-[var(--z-accent-text)]"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            router.push(`/${collabs[0].username}`);
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            e.stopPropagation();
                            router.push(`/${collabs[0].username}`);
                          }}
                        >
                          {collabs[0].username}
                        </span>
                      ) : (
                        <span title={collabs.map((c) => c.username).join(", ")}>
                          {collabs.length} others
                        </span>
                      )}
                    </>
                  ) : null}
                </p>
                <span className="text-[11px] text-[var(--z-muted)]">·</span>
                <time
                  dateTime={post.createdAt}
                  className="shrink-0 text-[11px] text-[var(--z-muted)]"
                >
                  {formatPostTime(post.createdAt)}
                </time>
                {post.followersOnly ? (
                  <span
                    className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-[var(--z-muted)]"
                    title={t("Only followers can see this post")}
                  >
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                      <rect x="5" y="11" width="14" height="9" rx="2" />
                      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                    </svg>
                    <span className="sr-only">{t("Followers only")}</span>
                  </span>
                ) : null}
                {showSuggested ? (
                  <button
                    type="button"
                    className="ml-1 rounded-full bg-[var(--z-surface-soft)] px-2.5 py-0.5 text-[11px] font-bold hover:bg-[var(--z-accent)] hover:text-[var(--z-ink-fg)]"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void api.follow(author.username).catch(() => undefined);
                    }}
                  >
                    {t("Follow")}
                  </button>
                ) : null}
              </div>
              {post.location ? (
                <p className="mt-0.5 truncate text-[11px] leading-tight text-[var(--z-muted)]">
                  {post.location}
                </p>
              ) : null}
            </div>
          </Link>
        ) : (
          <p className="flex-1 text-[12px] font-bold">Post</p>
        )}
        <PostMenu
          post={post}
          onDeleted={() => onRemoved?.(post.id)}
          onArchived={() => onRemoved?.(post.id)}
          onShare={() => setShareOpen(true)}
          onUpdated={(next) => sync(next)}
        />
      </header>

      <FeedMedia
        post={post}
        slide={slide}
        className="z-moment-media"
        // One tap detector handles double-tap (no separate onDoubleClick,
        // which fired a second like + burst on desktop double-clicks).
        onClick={onMediaDoubleIntent}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 via-black/20 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0c0e12]/90 via-[#0c0e12]/30 to-transparent" />
        {slides.length > 1 ? (
          <>
            <div className="absolute right-3 top-3 z-[5] rounded-full bg-[var(--z-text)] px-2.5 py-1 text-[10px] font-bold tracking-widest text-[var(--z-bg)]">
              <span className="text-[var(--z-like)]">{slide + 1}</span>
              <span className="text-[var(--z-muted)]"> / </span>
              <span>{slides.length}</span>
            </div>
            <button
              type="button"
              aria-label={t("Previous")}
              className="absolute left-3 top-1/2 z-[5] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--z-text)] text-[var(--z-bg)] opacity-0 transition-opacity group-hover:opacity-100 disabled:opacity-0"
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
              aria-label={t("Next")}
              className="absolute right-3 top-1/2 z-[5] flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--z-text)] text-[var(--z-bg)] opacity-0 transition-opacity group-hover:opacity-100 disabled:opacity-0"
              disabled={slide >= slides.length - 1}
              onClick={(e) => {
                e.stopPropagation();
                setSlide((s) => Math.min(slides.length - 1, s + 1));
              }}
            >
              ›
            </button>
            <div
              className={[
                "absolute left-1/2 z-[5] flex -translate-x-1/2 items-center gap-1.5",
                post.audioUrl ? "bottom-12" : "bottom-3",
              ].join(" ")}
            >
              {slides.map((_, i) => (
                <span
                  key={i}
                  className={
                    i === slide
                      ? "h-2 w-2 rounded-full bg-white shadow-[0_0_4px_rgba(0,0,0,0.5)]"
                      : "h-1.5 w-1.5 rounded-full bg-white/55 shadow-[0_0_4px_rgba(0,0,0,0.4)]"
                  }
                />
              ))}
            </div>
          </>
        ) : null}
        {post.isReel ? (
          <div className="absolute left-3 top-3 z-[5] flex items-center gap-1.5 rounded-full bg-[var(--z-text)] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[var(--z-bg)]">
            REELS
          </div>
        ) : null}
        {heartBurst ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="z-heart-burst text-[var(--z-like)] drop-shadow-lg">
              <HeartIcon filled size={80} />
            </span>
          </div>
        ) : null}
      </FeedMedia>

      <div className="px-5 pb-4 pt-3.5">
        {post.poll ? (
          <PostPollCard postId={post.id} initial={post.poll} isOwn={Boolean(post.isOwn)} />
        ) : null}
        {post.communityNote ? (
          <CommunityNoteBox postId={post.id} note={post.communityNote} />
        ) : null}
        {post.audioTitle ? (
          <Link000
            href={`/audio/${encodeURIComponent(post.audioTitle)}${post.isReel ? `?from=${post.id}` : ""}`}
            className="mb-2 inline-flex max-w-full items-center gap-1 truncate text-[12px] text-[var(--z-muted)] hover:text-[var(--z-text,inherit)]"
          >
            <MusicIcon size={12} className="shrink-0" aria-hidden />
            {post.audioTitle}
          </Link000>
        ) : null}

        <div className="mb-2 mt-2 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              data-action="like"
              aria-label={post.likedByViewer ? t("Unlike") : t("Like")}
              aria-pressed={Boolean(post.likedByViewer)}
              disabled={post.likedByViewer === undefined}
              onClick={() => likeFromGesture()}
              className={[
                "flex items-center gap-1.5 transition-transform active:scale-125 disabled:opacity-40",
                post.likedByViewer
                  ? "text-[var(--z-like)] like-pop"
                  : "text-[var(--z-muted)] hover:text-[var(--z-text)]",
              ].join(" ")}
            >
              <HeartIcon filled={Boolean(post.likedByViewer)} />
              {typeof post.likesCount === "number" && post.likesCount > 0 ? (
                <span className="text-[12px] font-bold tabular-nums">
                  {post.likesCount.toLocaleString()}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              data-action="comment"
              aria-label={t("Comment")}
              onClick={() => setCommentsOpen(true)}
              className="flex items-center gap-1.5 text-[var(--z-muted)] transition-colors hover:text-[var(--z-text)]"
            >
              <CommentIcon />
              {typeof post.commentsCount === "number" &&
              post.commentsCount > 0 ? (
                <span className="text-[12px] font-medium tabular-nums">
                  {post.commentsCount.toLocaleString()}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              data-action="share"
              aria-label={t("Share")}
              onClick={() => setShareOpen(true)}
              className="text-[var(--z-muted)] transition-colors hover:text-[var(--z-text)]"
            >
              <ShareIcon />
            </button>
          </div>
          <button
            type="button"
            data-action="save"
            aria-label={post.savedByViewer ? t("Unsave") : t("Save")}
            aria-pressed={Boolean(post.savedByViewer)}
            disabled={post.savedByViewer === undefined}
            onClick={() => void toggleSave()}
            onContextMenu={(e) => {
              if (post.savedByViewer === undefined) return;
              e.preventDefault();
              setCollectionOpen(true);
            }}
            title={t("Save · right-click for collections")}
            className={[
              "transition-[color,transform] active:scale-90 disabled:opacity-40 motion-reduce:transform-none",
              post.savedByViewer
                ? "text-[var(--z-text)] like-pop"
                : "text-[var(--z-muted)] hover:text-[var(--z-text)]",
            ].join(" ")}
          >
            <BookmarkIcon filled={Boolean(post.savedByViewer)} />
          </button>
        </div>

        {typeof post.likesCount === "number" && post.likesCount > 0 ? (
          <button
            type="button"
            className="mb-1.5 block text-[13px]"
            onClick={() => setLikersOpen(true)}
          >
            {t("Liked by")}{" "}
            <span className="font-bold hover:underline">
              {t("{count} others", { count: post.likesCount.toLocaleString() })}
            </span>
          </button>
        ) : (
          <button
            type="button"
            className="mb-1.5 block text-[13px]"
            onClick={() => likeFromGesture(true)}
          >
            {t("Be the first to")} <span className="font-semibold">{t("like this")}</span>
          </button>
        )}

        {post.caption ? (
          <p className="text-[13px] leading-[18px]">
            {author ? (
              <Link000
                href={`/${author.username}`}
                className="mr-1.5 font-bold"
              >
                {author.username}
              </Link000>
            ) : null}
            <span className="whitespace-pre-wrap break-words text-[var(--z-text)]">
              {renderCaptionWithTags(captionText ?? "")}
            </span>
            {captionLong ? (
              <button
                type="button"
                className="ml-1 text-[var(--z-muted)]"
                onClick={() => setCaptionExpanded((v) => !v)}
              >
                {captionExpanded ? t("less") : t("more")}
              </button>
            ) : null}
          </p>
        ) : null}

        {typeof post.commentsCount === "number" && post.commentsCount > 0 ? (
          <button
            type="button"
            onClick={() => setCommentsOpen(true)}
            className="mt-2 block text-[12px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
          >
            {t("View all {count} comments", { count: post.commentsCount })}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setCommentsOpen(true)}
          className="mt-3 flex w-full items-center gap-2.5 rounded-full bg-[color-mix(in_srgb,var(--z-surface-soft)_60%,transparent)] px-3 py-1.5 text-left"
        >
          {me ? (
            <Avatar
              src={me.avatarUrl}
              name={me.username}
              size="sm"
              className="!h-7 !w-7"
            />
          ) : null}
          <span className="flex-1 text-[13px] text-[var(--z-muted)]">
            {t("Add a comment…")}
          </span>
          <span className="text-[12px] font-bold text-[var(--z-accent-text)]">
            {t("Post")}
          </span>
        </button>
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
      {collectionOpen ? (
        <SaveToCollectionSheet
          open
          postIds={[post.id]}
          onClose={() => setCollectionOpen(false)}
          onSaved={() => sync({ ...post, savedByViewer: true })}
        />
      ) : null}
    </article>
  );
}
