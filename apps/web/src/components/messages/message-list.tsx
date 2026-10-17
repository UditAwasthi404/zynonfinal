"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { ChatMessage, ChatUser } from "@/lib/types";
import { isEncryptedPayload } from "@/lib/e2e-crypto";
import { mediaUrl } from "@/lib/media-url";
import { MediaFrame } from "@/components/media/media-frame";
import { MediaLightbox } from "@/components/media/media-lightbox";
import { Avatar } from "@/components/profile/avatar";

export type LocalMessage = ChatMessage & {
  pending?: boolean;
  failed?: boolean;
  clientId?: string;
  /** Cleared plaintext after E2E decrypt */
  decryptedText?: string;
};

type OtherUser = {
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

function sameDay(a: string, b: string) {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function formatDayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (sameDay(iso, now.toISOString())) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(iso, yesterday.toISOString())) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function formatBubbleTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function StatusTicks({
  pending,
  failed,
  seen,
}: {
  pending?: boolean;
  failed?: boolean;
  seen?: boolean;
}) {
  if (failed) {
    return (
      <span className="inline-flex text-[var(--z-danger)]" aria-label="Failed">
        !
      </span>
    );
  }
  if (pending) {
    return (
      <svg
        aria-label="Sending"
        viewBox="0 0 16 16"
        className="h-3 w-3 animate-spin text-white/70"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      >
        <circle cx="8" cy="8" r="5.5" opacity="0.35" />
        <path strokeLinecap="round" d="M8 2.5a5.5 5.5 0 0 1 5.5 5.5" />
      </svg>
    );
  }
  return (
    <svg
      aria-label={seen ? "Seen" : "Sent"}
      viewBox="0 0 18 12"
      className={[
        "h-3 w-[14px]",
        seen ? "text-white" : "text-white/70",
      ].join(" ")}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m1.5 6.5 3 3 6-7" />
      {seen ? (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="m6.5 6.5 3 3 6-7"
          className="z-msg-tick-pop"
        />
      ) : null}
    </svg>
  );
}

function TypingDots({
  name,
  avatar,
}: {
  name?: string;
  avatar?: OtherUser | null;
}) {
  return (
    <div className="z-msg-row z-msg-row-in-other mb-1 flex items-end gap-2">
      <div className="w-7 shrink-0">
        {avatar ? (
          <Avatar
            src={avatar.avatarUrl}
            name={avatar.fullName || avatar.username}
            size="sm"
            className="!h-7 !w-7 !text-[10px]"
          />
        ) : null}
      </div>
      <div
        className="z-msg-bubble z-msg-bubble-other inline-flex items-center gap-1.5 px-4 py-3"
        aria-live="polite"
      >
        <span className="sr-only">
          {name ? `${name} is typing` : "Typing"}
        </span>
        <span className="z-msg-dot" />
        <span className="z-msg-dot" style={{ animationDelay: "140ms" }} />
        <span className="z-msg-dot" style={{ animationDelay: "280ms" }} />
      </div>
    </div>
  );
}

function MessageBubble({
  m,
  showAvatar,
  showSenderName,
  peer,
  isFirstInGroup,
  isLastInGroup,
  animate,
  showSeen,
  onOpenMedia,
}: {
  m: LocalMessage;
  showAvatar: boolean;
  showSenderName: boolean;
  peer?: ChatUser | OtherUser | null;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  animate: boolean;
  showSeen: boolean;
  onOpenMedia?: (url: string) => void;
}) {
  const own = m.isOwn;
  const type = m.type ?? "TEXT";
  const media = type === "GIF" || type === "IMAGE" ? mediaUrl(m.mediaUrl) : null;
  const isMedia =
    type === "GIF" ||
    type === "IMAGE" ||
    type === "POST_SHARE" ||
    type === "STORY_REPLY" ||
    type === "STORY_SHARE";
  const isTexty = type === "TEXT" || type === "VOICE";
  const storyPreview =
    m.sharedStory ??
    (m.mediaUrl && (type === "STORY_REPLY" || type === "STORY_SHARE")
      ? {
          id: m.sharedStoryId ?? "story",
          imageUrl: m.mediaUrl,
          mediaType: "IMAGE" as const,
          caption: null,
          author: m.sender ?? {
            id: m.senderId,
            username: "story",
            fullName: null,
            avatarUrl: null,
          },
        }
      : null);
  const encrypted = isEncryptedPayload(m.text);
  const displayText = encrypted
    ? m.decryptedText ?? "🔒 Encrypted message"
    : m.text;
  const senderName =
    peer?.fullName?.trim() ||
    (peer && "username" in peer ? peer.username : null) ||
    "Member";

  const clusterClass = (() => {
    if (!isTexty) return "rounded-[16px]";
    if (own) {
      return [
        "rounded-[20px]",
        !isFirstInGroup ? "rounded-tr-[6px]" : "",
        !isLastInGroup ? "rounded-br-[6px]" : "rounded-br-[6px]",
        isLastInGroup ? "rounded-br-[5px]" : "",
      ].join(" ");
    }
    return [
      "rounded-[20px]",
      !isFirstInGroup ? "rounded-tl-[6px]" : "",
      !isLastInGroup ? "rounded-bl-[6px]" : "rounded-bl-[5px]",
    ].join(" ");
  })();

  return (
    <div
      className={[
        "z-msg-row flex items-end gap-2",
        own ? "justify-end" : "justify-start",
        animate ? (own ? "z-msg-row-in-own" : "z-msg-row-in-other") : "",
        isLastInGroup ? "mb-2.5" : "mb-0.5",
      ].join(" ")}
    >
      {!own ? (
        <div className="w-8 shrink-0 self-end">
          {showAvatar && peer ? (
            <Link href={`/${"username" in peer ? peer.username : ""}`}>
              <Avatar
                src={peer.avatarUrl}
                name={senderName}
                size="sm"
                className="!h-8 !w-8 !text-[10px] ring-2 ring-[var(--z-bg)]"
              />
            </Link>
          ) : (
            <div className="h-8 w-8" />
          )}
        </div>
      ) : null}

      <div
        className={[
          "z-msg-bubble group relative max-w-[min(78%,440px)] text-[15px] leading-[1.35]",
          clusterClass,
          isTexty ? "px-3.5 py-2" : "overflow-hidden p-0.5",
          isTexty
            ? own
              ? "z-msg-bubble-own text-white"
              : "z-msg-bubble-other text-[var(--z-text)]"
            : own
              ? "z-msg-bubble-own-media"
              : "z-msg-bubble-other-media",
          m.failed ? "z-msg-bubble-failed" : "",
          m.pending ? "z-msg-bubble-pending" : "",
        ].join(" ")}
      >
        {showSenderName && !own ? (
          <p className="mb-0.5 px-0.5 text-[11px] font-semibold text-[var(--z-accent)]">
            {senderName}
          </p>
        ) : null}
        {media ? (
          <button
            type="button"
            className="z-msg-media block overflow-hidden rounded-[14px]"
            onClick={() => onOpenMedia?.(media)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={media}
              alt={type === "GIF" ? "GIF" : "Image"}
              className="max-h-72 max-w-full object-cover"
              loading="lazy"
            />
          </button>
        ) : null}

        {type === "VOICE" ? (
          <div className="flex items-center gap-2 py-0.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="currentColor"
              >
                <path d="M8 5v14l11-7L8 5z" />
              </svg>
            </span>
            <audio
              controls
              src={mediaUrl(m.mediaUrl)}
              className="max-w-[200px] flex-1"
              preload="metadata"
            />
          </div>
        ) : null}

        {type === "POST_SHARE" && m.sharedPost ? (
          <Link
            href={`/p/${encodeURIComponent(m.sharedPost.id)}`}
            className="block w-[220px] overflow-hidden rounded-[14px] bg-[var(--z-surface)] text-[var(--z-text)]"
          >
            <div className="aspect-square w-full bg-[var(--z-surface-soft)]">
              <MediaFrame
                src={m.sharedPost.imageUrl}
                mediaType={m.sharedPost.mediaType}
                alt={m.sharedPost.caption ?? "Shared post"}
                mode="thumb"
                className="aspect-square h-full w-full object-cover"
              />
            </div>
            <div className="px-3 py-2">
              <p className="text-xs font-medium">
                @{m.sharedPost.author.username}
              </p>
              {m.sharedPost.caption ? (
                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--z-muted)]">
                  {m.sharedPost.caption}
                </p>
              ) : null}
            </div>
          </Link>
        ) : null}

        {(type === "STORY_REPLY" || type === "STORY_SHARE") && storyPreview ? (
          <div className="w-[220px] overflow-hidden rounded-[14px] bg-[var(--z-surface)] text-[var(--z-text)]">
            <div className="relative aspect-[9/16] max-h-56 w-full bg-[var(--z-surface-soft)]">
              <MediaFrame
                src={storyPreview.imageUrl}
                mediaType={storyPreview.mediaType}
                alt={
                  type === "STORY_REPLY"
                    ? "Story reply"
                    : (storyPreview.caption ?? "Shared story")
                }
                mode="thumb"
                className="h-full w-full object-cover"
              />
              <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                Story
              </span>
            </div>
            <div className="px-3 py-2">
              <p className="text-xs font-semibold text-[var(--z-muted)]">
                {type === "STORY_REPLY"
                  ? own
                    ? "You replied to their story"
                    : "Replied to your story"
                  : "Shared a story"}
              </p>
              <p className="mt-0.5 text-xs font-medium">
                @{storyPreview.author.username}
              </p>
            </div>
          </div>
        ) : null}

        {displayText ? (
          <p
            className={[
              "whitespace-pre-wrap break-words text-[var(--z-text)]",
              isMedia ? "px-3 py-2 text-sm" : "",
              type === "STORY_REPLY" || type === "STORY_SHARE"
                ? "rounded-b-[14px] bg-[var(--z-surface)]"
                : "",
            ].join(" ")}
          >
            {displayText}
            {encrypted && m.decryptedText ? (
              <span
                className={[
                  "ml-1.5 inline-block align-middle text-[10px]",
                  own ? "text-white/70" : "text-[var(--z-muted)]",
                ].join(" ")}
                title="End-to-end encrypted"
              >
                🔒
              </span>
            ) : null}
          </p>
        ) : null}

        {m.failed ? (
          <p
            className={[
              "mt-1 text-[11px] font-medium",
              isTexty ? "" : "px-3 pb-2",
              own && isTexty ? "text-white/90" : "text-[var(--z-danger)]",
            ].join(" ")}
          >
            Failed to send · tap to retry later
          </p>
        ) : null}

        {/* meta strip — always for own / media; hover for peer text */}
        <div
          className={[
            "mt-0.5 flex items-center gap-1",
            own ? "justify-end" : "justify-start",
            isMedia && !m.text
              ? "absolute bottom-2 right-2 rounded-full bg-black/45 px-1.5 py-0.5"
              : "",
            !own && isTexty
              ? "opacity-0 transition-opacity duration-150 group-hover:opacity-100"
              : "",
          ].join(" ")}
        >
          <span
            className={[
              "text-[10px] tabular-nums leading-none",
              own && isTexty
                ? "text-white/75"
                : isMedia
                  ? "text-white"
                  : "text-[var(--z-muted)]",
            ].join(" ")}
          >
            {formatBubbleTime(m.createdAt)}
          </span>
          {own ? (
            <StatusTicks
              pending={m.pending}
              failed={m.failed}
              seen={showSeen}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function MessageList({
  messages,
  otherUser,
  isGroup = false,
  peerLastReadAt,
  peerTyping,
  embedded = false,
  hasMore,
  loadingMore,
  onLoadMore,
  header,
  encryptionOn = false,
}: {
  messages: LocalMessage[];
  otherUser?: OtherUser | null;
  isGroup?: boolean;
  peerLastReadAt?: string | null;
  peerTyping?: boolean;
  embedded?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  header?: ReactNode;
  encryptionOn?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const primedIds = useRef(new Set<string>());
  const booted = useRef(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [stickyDay, setStickyDay] = useState<string | null>(null);
  const lastId = messages[messages.length - 1]?.id;
  const firstId = messages[0]?.id;

  useEffect(() => {
    if (!stickToBottom.current) return;
    bottomRef.current?.scrollIntoView({
      behavior: messages.length < 3 ? "auto" : "smooth",
      block: "end",
    });
  }, [lastId, messages.length, peerTyping]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || stickToBottom.current) return;
    const prev = (el as HTMLDivElement & { __prevHeight?: number }).__prevHeight;
    if (typeof prev === "number") {
      el.scrollTop = el.scrollHeight - prev;
    }
  }, [firstId]);

  // After first paint, only brand-new messages animate
  useEffect(() => {
    for (const m of messages) primedIds.current.add(m.clientId ?? m.id);
    booted.current = true;
  }, [messages]);

  const lastOwnId = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m?.isOwn && !m.pending && !m.failed) return m.id;
    }
    return null;
  })();

  const readAtMs = peerLastReadAt ? new Date(peerLastReadAt).getTime() : 0;

  function updateStickyDay() {
    const el = scrollerRef.current;
    if (!el) return;
    const markers = el.querySelectorAll<HTMLElement>("[data-day-marker]");
    let current: string | null = null;
    const top = el.getBoundingClientRect().top + 8;
    for (const marker of markers) {
      if (marker.getBoundingClientRect().top <= top + 40) {
        current = marker.dataset.dayMarker ?? null;
      }
    }
    setStickyDay(current);
  }

  return (
    <>
      <div className="relative min-h-0 flex-1">
        {stickyDay ? (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
            <span className="z-msg-day-sticky">{stickyDay}</span>
          </div>
        ) : null}

        <div
          ref={scrollerRef}
          className={[
            "z-msg-stage h-full min-h-0 overflow-y-auto px-3 py-3 sm:px-5",
            embedded ? "" : "",
          ].join(" ")}
          onScroll={() => {
            const el = scrollerRef.current;
            if (!el) return;
            const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
            stickToBottom.current = distance < 100;
            updateStickyDay();
            if (el.scrollTop < 56 && hasMore && !loadingMore) {
              (el as HTMLDivElement & { __prevHeight?: number }).__prevHeight =
                el.scrollHeight;
              onLoadMore?.();
            }
          }}
        >
          {hasMore ? (
            <div className="mb-4 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => {
                  const el = scrollerRef.current;
                  if (el) {
                    (
                      el as HTMLDivElement & { __prevHeight?: number }
                    ).__prevHeight = el.scrollHeight;
                  }
                  stickToBottom.current = false;
                  onLoadMore?.();
                }}
                className="z-msg-load-more"
              >
                {loadingMore ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="z-skeleton h-3 w-3 !rounded-full" />
                    Loading…
                  </span>
                ) : (
                  "Load earlier messages"
                )}
              </button>
            </div>
          ) : null}

          {header}

          {messages.length === 0 && !peerTyping ? (
            <p className="z-fade py-10 text-center text-sm text-[var(--z-muted)]">
              Say hello — messages appear here.
            </p>
          ) : (
            messages.map((m, i) => {
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const showDay = !prev || !sameDay(prev.createdAt, m.createdAt);
              const gapOk = (a: LocalMessage, b: LocalMessage) =>
                new Date(b.createdAt).getTime() -
                  new Date(a.createdAt).getTime() <=
                5 * 60 * 1000;
              const sameSender =
                (a: LocalMessage, b: LocalMessage) =>
                  a.isOwn === b.isOwn && a.senderId === b.senderId;
              const isFirstInGroup =
                !prev ||
                !sameSender(prev, m) ||
                !sameDay(prev.createdAt, m.createdAt) ||
                !gapOk(prev, m);
              const isLastInGroup =
                !next ||
                !sameSender(next, m) ||
                !sameDay(next.createdAt, m.createdAt) ||
                !gapOk(m, next);
              const showAvatar = !m.isOwn && isLastInGroup;
              const showSenderName = Boolean(isGroup && !m.isOwn && isFirstInGroup);
              const peer: ChatUser | OtherUser | null | undefined =
                m.sender ?? otherUser;
              const showSeen =
                m.isOwn &&
                m.id === lastOwnId &&
                readAtMs > 0 &&
                new Date(m.createdAt).getTime() <= readAtMs;
              const key = m.clientId ?? m.id;
              const animate =
                !booted.current ||
                !primedIds.current.has(key) ||
                Boolean(m.pending);
              const stagger = !booted.current
                ? Math.min(i, 14) * 28
                : undefined;

              return (
                <div
                  key={key}
                  style={
                    stagger != null
                      ? ({ "--z-msg-delay": `${stagger}ms` } as CSSProperties)
                      : undefined
                  }
                >
                  {showDay ? (
                    <div
                      className="z-msg-day my-4 flex justify-center"
                      data-day-marker={formatDayLabel(m.createdAt)}
                    >
                      <span className="z-msg-day-pill">
                        {formatDayLabel(m.createdAt)}
                      </span>
                    </div>
                  ) : null}
                  <MessageBubble
                    m={m}
                    showAvatar={showAvatar}
                    showSenderName={showSenderName}
                    peer={peer}
                    isFirstInGroup={isFirstInGroup}
                    isLastInGroup={isLastInGroup}
                    animate={animate}
                    showSeen={showSeen}
                    onOpenMedia={setLightbox}
                  />
                  {showSeen ? (
                    <p className="z-msg-seen mb-2 pr-1 text-right text-[11px] font-medium text-[var(--z-muted)]">
                      Seen
                    </p>
                  ) : null}
                </div>
              );
            })
          )}

          {peerTyping ? (
            <TypingDots name={otherUser?.username} avatar={otherUser} />
          ) : null}
          {encryptionOn ? (
            <p className="pb-2 pt-1 text-center text-[11px] text-[var(--z-muted)]">
              🔒 Messages in this chat are end-to-end encrypted
            </p>
          ) : null}
          <div ref={bottomRef} className="h-1" />
        </div>
      </div>

      <MediaLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}
