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
import { ApiError, api } from "@/lib/api";
import { isEncryptedPayload } from "@/lib/e2e-crypto";
import { mediaUrl } from "@/lib/media-url";
import {
  decodeMusicMessageMeta,
  musicMessagePreview,
  listenTogetherState,
} from "@/lib/music-message";
import { MediaFrame } from "@/components/media/media-frame";
import { MediaLightbox } from "@/components/media/media-lightbox";
import { REACTIONS } from "./message-actions";
import { Avatar } from "@/components/profile/avatar";
import { LockIcon, MusicIcon } from "@/components/ui/icons";
import { Portal } from "@/components/ui/portal";
import { PollCard, RpsCard, isRps, parsePoll, rpsText } from "./chat-interactive";
import { toast } from "@/components/ui/toaster";

export type LocalMessage = Omit<ChatMessage, "clientId"> & {
  pending?: boolean;
  failed?: boolean;
  clientId?: string | null;
  /** Cleared plaintext after E2E decrypt */
  decryptedText?: string;
  /** Original send payload so failed messages can retry */
  retryPayload?: {
    type: "TEXT" | "GIF" | "IMAGE" | "VOICE" | "MUSIC";
    text?: string;
    mediaUrl?: string;
    durationMs?: number;
  };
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

function formatSeenLabel(iso: string, exact: boolean) {
  if (exact) {
    return `Seen ${new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })}`;
  }
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Seen just now";
  if (mins < 60) return `Seen ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Seen ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Seen yesterday";
  if (days < 7) {
    return `Seen ${new Date(iso).toLocaleDateString(undefined, { weekday: "short" })}`;
  }
  return `Seen ${new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })}`;
}

function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function StatusTicks({
  pending,
  failed,
  delivered,
  seen,
}: {
  pending?: boolean;
  failed?: boolean;
  delivered?: boolean;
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
  if (seen || delivered) {
    return (
      <svg
        aria-label={seen ? "Seen" : "Delivered"}
        viewBox="0 0 18 12"
        className={[
          "h-3 w-[14px]",
          seen ? "text-[var(--z-accent-text)]" : "text-white/70",
        ].join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="m1.5 6.5 3 3 6-7" />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="m6.5 6.5 3 3 6-7"
          className={seen ? "z-msg-tick-pop" : undefined}
        />
      </svg>
    );
  }
  return (
    <svg
      aria-label="Sent"
      viewBox="0 0 12 12"
      className="h-3 w-3 text-white/70"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m1.5 6.5 3 3 6-7" />
    </svg>
  );
}

const VOICE_BARS = 22;

function voiceBarHeights(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return Array.from({ length: VOICE_BARS }, (_, i) => {
    const n = ((h >> (i % 16)) ^ (i * 17)) & 255;
    return 0.22 + (n / 255) * 0.78;
  });
}

function MusicCard({
  src,
  text,
  durationMs,
  own,
  createdAt,
  listeners = [],
  onJoinTogether,
}: {
  src: string;
  text?: string | null;
  durationMs?: number | null;
  own?: boolean;
  createdAt?: string;
  /** People who joined the listen-together session (🎧 reactions). */
  listeners?: { username: string; isOwn: boolean }[];
  onJoinTogether?: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const meta = decodeMusicMessageMeta(text);
  const together = Boolean(meta?.together && createdAt);
  const [, forceTick] = useState(0);
  const session = together ? listenTogetherState(createdAt!, durationMs) : null;

  // While a session is live, re-render every 15s (live → ended) and keep a
  // playing listener within 1.5s of the shared clock.
  useEffect(() => {
    if (!together || !session?.live) return;
    const id = window.setInterval(() => {
      forceTick((n) => n + 1);
      const audio = audioRef.current;
      if (!audio || audio.paused || !createdAt) return;
      const st = listenTogetherState(createdAt, durationMs);
      if (!st.live) {
        audio.pause();
        setPlaying(false);
      } else if (Math.abs(audio.currentTime - st.positionSec) > 1.5) {
        audio.currentTime = st.positionSec;
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [together, session?.live, createdAt, durationMs]);

  function joinTogether() {
    const audio = audioRef.current;
    if (!audio || !createdAt) return;
    const st = listenTogetherState(createdAt, durationMs);
    audio.loop = true;
    audio.currentTime = st.positionSec;
    void audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => undefined);
    if (!listeners.some((l) => l.isOwn)) onJoinTogether?.();
  }

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (!audio.duration || Number.isNaN(audio.duration)) return;
      setProgress(audio.currentTime / audio.duration);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  const card = (
    <div
      className={[
        "flex min-w-[220px] max-w-[260px] items-center gap-2.5 py-0.5",
        own ? "text-white" : "text-[var(--z-text)]",
      ].join(" ")}
    >
      <audio ref={audioRef} src={src} preload="metadata" />
      <div
        className={[
          "relative h-11 w-11 shrink-0 overflow-hidden rounded-lg",
          own ? "bg-white/15" : "bg-[var(--z-accent-soft)]",
        ].join(" ")}
      >
        {meta?.artworkUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={meta.artworkUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <span
            className={[
              "flex h-full w-full items-center justify-center",
              own ? "text-white/85" : "text-[var(--z-accent-text)]",
            ].join(" ")}
          >
            <MusicIcon size={16} />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold leading-tight">
          {meta?.title || "Music"}
        </p>
        <p
          className={[
            "truncate text-[11px]",
            own ? "text-white/70" : "text-[var(--z-muted)]",
          ].join(" ")}
        >
          {meta?.artist || "Track"}
          {durationMs ? ` · ${formatDuration(durationMs)}` : ""}
        </p>
        <div
          className={[
            "mt-1.5 h-1 overflow-hidden rounded-full",
            own ? "bg-white/25" : "bg-[var(--z-border)]",
          ].join(" ")}
        >
          <div
            className={[
              "h-full rounded-full",
              own ? "bg-white" : "bg-[var(--z-accent)]",
            ].join(" ")}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>
      <button
        type="button"
        className={[
          "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95",
          own
            ? "bg-white/20"
            : "bg-[var(--z-accent-soft)] text-[var(--z-accent-text)]",
        ].join(" ")}
        aria-label={playing ? "Pause" : "Play"}
        onClick={() => {
          const audio = audioRef.current;
          if (!audio) return;
          if (playing) {
            audio.pause();
            setPlaying(false);
          } else {
            void audio
              .play()
              .then(() => setPlaying(true))
              .catch(() => undefined);
          }
        }}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M8 5v14l11-7L8 5z" />
          </svg>
        )}
      </button>
    </div>
  );
  if (!together || !session) return card;
  return (
    <div className="max-w-[260px]">
      {card}
      <div
        className={[
          "mt-2 flex items-center gap-2 rounded-[14px] px-2.5 py-2",
          own ? "bg-white/15" : "bg-[var(--z-surface-soft)]",
        ].join(" ")}
      >
        <span aria-hidden className={session.live ? "flex h-3.5 items-end gap-[2px]" : "text-[13px]"}>
          {session.live ? (
            <>
              {[0, 180, 360].map((d) => (
                <i
                  key={d}
                  className={["block h-full w-[3px] rounded-full bg-current", playing ? "z-eq-bar" : "scale-y-50"].join(" ")}
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </>
          ) : (
            "🎧"
          )}
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">
          {session.live
            ? listeners.length
              ? `${listeners.length} listening together`
              : "Listen together · live"
            : `Listened together${listeners.length ? ` · ${listeners.length}` : ""}`}
        </span>
        {session.live ? (
          <button
            type="button"
            onClick={joinTogether}
            className={[
              "z-press h-7 shrink-0 rounded-full px-3 text-[12px] font-semibold",
              own ? "bg-white text-[var(--z-accent)]" : "bg-[var(--z-accent)] text-white",
            ].join(" ")}
          >
            {playing ? "Synced" : listeners.some((l) => l.isOwn) ? "Rejoin" : "Join"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function VoicePlayer({
  src,
  durationMs,
  own,
}: {
  src: string;
  durationMs?: number | null;
  own?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(durationMs ?? 0);
  const bars = voiceBarHeights(src);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (!audio.duration || Number.isNaN(audio.duration)) return;
      setProgress(audio.currentTime / audio.duration);
      setDuration(audio.duration * 1000);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("loadedmetadata", onTime);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("loadedmetadata", onTime);
    };
  }, []);

  return (
    <div
      className={[
        "flex min-w-[200px] items-center gap-2.5 rounded-[16px] px-1.5 py-1",
        own ? "text-white" : "text-[var(--z-text)]",
      ].join(" ")}
    >
      <audio ref={audioRef} src={src} preload="metadata" />
      <button
        type="button"
        className={[
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95",
          own
            ? "bg-white/20"
            : "bg-[var(--z-accent-soft)] text-[var(--z-accent-text)]",
        ].join(" ")}
        aria-label={playing ? "Pause" : "Play"}
        onClick={() => {
          const audio = audioRef.current;
          if (!audio) return;
          if (playing) {
            audio.pause();
            setPlaying(false);
          } else {
            void audio
              .play()
              .then(() => setPlaying(true))
              .catch(() => undefined);
          }
        }}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
            <path d="M8 5v14l11-7L8 5z" />
          </svg>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex h-8 items-center gap-[2px]">
          {bars.map((h, i) => {
            const lit = i / bars.length <= (playing || progress > 0 ? progress : 1);
            return (
              <span
                key={i}
                className={[
                  "inline-block w-[3px] rounded-full",
                  own
                    ? lit
                      ? "bg-white"
                      : "bg-white/30"
                    : lit
                      ? "bg-[var(--z-accent)]"
                      : "bg-[var(--z-border)]",
                ].join(" ")}
                style={{
                  height: `${Math.round(h * 100)}%`,
                  opacity: lit ? 1 : 0.55,
                }}
              />
            );
          })}
        </div>
        <p
          className={[
            "mt-0.5 text-[10px] font-medium tabular-nums",
            own ? "text-white/75" : "text-[var(--z-muted)]",
          ].join(" ")}
        >
          {formatDuration(
            playing || progress > 0
              ? Math.max(0, duration * (1 - progress))
              : duration || durationMs || 0,
          )}
        </p>
      </div>
    </div>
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
  showDelivered,
  onOpenMedia,
  onRetry,
  onOpenActions,
  onReactEmoji,
  onReply,
  onJumpTo,
  onSendText,
}: {
  m: LocalMessage;
  showAvatar: boolean;
  showSenderName: boolean;
  peer?: ChatUser | OtherUser | null;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  animate: boolean;
  showSeen: boolean;
  showDelivered?: boolean;
  onOpenMedia?: (url: string) => void;
  onRetry?: (m: LocalMessage) => void;
  onOpenActions?: (m: LocalMessage) => void;
  onReactEmoji?: (m: LocalMessage, emoji: string) => void;
  onReply?: (m: LocalMessage) => void;
  onJumpTo?: (messageId: string) => void;
  /** Send a plain text message (e.g. an RPS rematch). */
  onSendText?: (text: string) => void;
}) {
  const own = m.isOwn;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const canInteract = !m.pending && !m.failed && !m.id.startsWith("tmp-");
  const type = m.type ?? "TEXT";
  const longPressRef = useRef<number | null>(null);
  const media = type === "GIF" || type === "IMAGE" ? mediaUrl(m.mediaUrl) : null;
  const isMedia =
    type === "GIF" ||
    type === "IMAGE" ||
    type === "POST_SHARE" ||
    type === "STORY_REPLY" ||
    type === "STORY_SHARE";
  const isTexty =
    type === "TEXT" || type === "VOICE" || type === "MUSIC" || type === "SNAP";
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
  const rawText = encrypted
    ? m.decryptedText ?? null
    : m.text;
  const undecryptable = encrypted && !m.decryptedText;
  const poll = type === "TEXT" && !undecryptable ? parsePoll(rawText) : null;
  const rps = type === "TEXT" && !undecryptable && isRps(rawText);
  const displayText =
    type === "MUSIC" || poll || rps
      ? null
      : undecryptable
        ? "Couldn't decrypt this message"
        : rawText;
  const senderName =
    peer?.fullName?.trim() ||
    (peer && "username" in peer ? peer.username : null) ||
    "Member";

  const clusterClass = (() => {
    if (!isTexty) return "rounded-[18px]";
    if (own) {
      return [
        "rounded-[22px]",
        !isFirstInGroup ? "rounded-tr-[8px]" : "",
        !isLastInGroup ? "rounded-br-[8px]" : "rounded-br-[6px]",
      ].join(" ");
    }
    return [
      "rounded-[22px]",
      !isFirstInGroup ? "rounded-tl-[8px]" : "",
      !isLastInGroup ? "rounded-bl-[8px]" : "rounded-bl-[6px]",
    ].join(" ");
  })();

  function clearLongPress() {
    if (longPressRef.current != null) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  }

  function openActions() {
    onOpenActions?.(m);
  }

  if (type === "SYSTEM" || type === "CALL") {
    return (
      <div
        className={[
          "z-msg-row flex justify-center",
          animate ? "z-msg-row-in-other" : "",
          isLastInGroup ? "mb-2.5" : "mb-1",
        ].join(" ")}
      >
        <p className="max-w-[85%] px-3 py-1 text-center text-[12px] leading-snug text-[var(--z-muted)]">
          {displayText || (type === "CALL" ? "Call" : "System")}
        </p>
      </div>
    );
  }

  if (m.deletedForAll) {
    const unsentLabel = own
      ? "You unsent a message"
      : `${senderName} unsent a message`;
    return (
      <div
        className={[
          "z-msg-row flex",
          own ? "justify-end" : "justify-start",
          animate ? (own ? "z-msg-row-in-own" : "z-msg-row-in-other") : "",
          isLastInGroup ? "mb-2.5" : "mb-0.5",
        ].join(" ")}
      >
        {!own ? <div className="w-8 shrink-0" /> : null}
        <p className="max-w-[min(78%,440px)] rounded-[16px] border border-dashed border-[var(--z-border)] px-3.5 py-2 text-[13px] italic text-[var(--z-muted)]">
          {unsentLabel}
        </p>
      </div>
    );
  }

  const replyPreview = m.replyTo;
  const reactionGroups = rps || poll ? [] : (() => {
    const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
    for (const r of m.reactions ?? []) {
      const cur = map.get(r.emoji);
      if (cur) {
        cur.count += 1;
        if (r.isOwn) cur.mine = true;
      } else {
        map.set(r.emoji, { emoji: r.emoji, count: 1, mine: Boolean(r.isOwn) });
      }
    }
    return [...map.values()];
  })();

  return (
    <div
      id={`msg-${m.id}`}
      className={[
        "z-msg-row group/row relative flex items-end gap-2",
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

      <div className="relative flex max-w-[min(78%,440px)] flex-col">
      {replyPreview ? (
        <button
          type="button"
          disabled={replyPreview.unavailable}
          onClick={() => onJumpTo?.(replyPreview.id)}
          title="Go to original message"
          className={[
            "mb-0.5 max-w-full truncate rounded-t-[12px] border-l-2 border-[var(--z-text)] bg-[var(--z-surface-soft)] px-2.5 py-1 text-left text-[11px] leading-snug text-[var(--z-muted)] transition-colors hover:text-[var(--z-text)]",
            own ? "self-end" : "self-start",
          ].join(" ")}
        >
          <span className="font-semibold">
            {replyPreview.sender?.username ?? "Message"}
          </span>
          <span className="ml-1 opacity-90">
            {replyPreview.unavailable
              ? "Original message unavailable"
              : replyPreview.type === "MUSIC"
                ? musicMessagePreview(replyPreview.text)
                : replyPreview.text?.trim() ||
                  (replyPreview.type === "IMAGE"
                    ? "Photo"
                    : replyPreview.type === "GIF"
                      ? "GIF"
                      : replyPreview.type === "VOICE"
                        ? "Voice message"
                        : "Message")}
          </span>
        </button>
      ) : null}

      <div
        className={[
          "z-msg-bubble group relative text-[15px] leading-[1.35]",
          clusterClass,
          poll || rps ? "p-1" : isTexty ? "px-4 py-2.5" : "overflow-hidden p-0.5",
          isTexty
            ? own
              ? "z-msg-bubble-own"
              : "z-msg-bubble-other text-[var(--z-text)]"
            : own
              ? "z-msg-bubble-own-media"
              : "z-msg-bubble-other-media",
          m.failed ? "z-msg-bubble-failed" : "",
          m.pending ? "z-msg-bubble-pending" : "",
        ].join(" ")}
        onContextMenu={(e) => {
          e.preventDefault();
          openActions();
        }}
        style={
          swipeX
            ? { transform: `translateX(${swipeX}px)`, transition: "none" }
            : { transition: "transform 200ms var(--z-ease-standard)" }
        }
        onTouchStart={(e) => {
          clearLongPress();
          const t = e.touches[0];
          swipeStart.current = t ? { x: t.clientX, y: t.clientY } : null;
          longPressRef.current = window.setTimeout(() => {
            longPressRef.current = null;
            swipeStart.current = null;
            setSwipeX(0);
            openActions();
          }, 480);
        }}
        onTouchMove={(e) => {
          clearLongPress();
          const start = swipeStart.current;
          const t = e.touches[0];
          if (!start || !t || !canInteract || !onReply) return;
          const dx = t.clientX - start.x;
          const dy = Math.abs(t.clientY - start.y);
          if (dy > 24 && Math.abs(dx) < dy) {
            swipeStart.current = null;
            setSwipeX(0);
            return;
          }
          // Swipe right to reply, with resistance past the trigger point.
          setSwipeX(dx > 0 ? Math.min(72, dx * 0.6) : 0);
        }}
        onTouchEnd={() => {
          clearLongPress();
          if (swipeX >= 48 && onReply) onReply(m);
          swipeStart.current = null;
          setSwipeX(0);
        }}
        onTouchCancel={() => {
          clearLongPress();
          swipeStart.current = null;
          setSwipeX(0);
        }}
        onDoubleClick={() => {
          if (canInteract) onReactEmoji?.(m, "❤️");
        }}
      >
        {m.forwardedFromId ? (
          <p
            className={[
              "mb-0.5 text-[11px] font-medium",
              own && isTexty ? "opacity-75" : "text-[var(--z-muted)]",
              isMedia ? "px-3 pt-2" : "",
            ].join(" ")}
          >
            Forwarded
          </p>
        ) : null}
        {showSenderName && !own ? (
          <p className="mb-0.5 px-0.5 text-[11px] font-semibold text-[var(--z-accent-text)]">
            {senderName}
          </p>
        ) : null}
        {media ? (
          <button
            type="button"
            aria-label={type === "GIF" ? "Open GIF" : "Open photo"}
            className={[
              "z-msg-media relative block max-w-full overflow-hidden rounded-[14px] bg-[var(--z-surface-soft)]",
              // Fixed-size bubble: media never sizes the chat row.
              type === "GIF" ? "h-[200px] w-[200px]" : "h-[260px] w-[208px]",
            ].join(" ")}
            onClick={() => onOpenMedia?.(media)}
          >
            <MediaFrame
              src={media}
              mediaType="IMAGE"
              alt={type === "GIF" ? "GIF" : "Image"}
              mode="thumb"
            />
          </button>
        ) : null}

        {type === "VOICE" ? (
          <VoicePlayer
            src={mediaUrl(m.mediaUrl)}
            durationMs={m.durationMs}
            own={own}
          />
        ) : null}

        {type === "MUSIC" && m.mediaUrl ? (
          <MusicCard
            src={mediaUrl(m.mediaUrl)}
            text={rawText}
            durationMs={m.durationMs}
            own={own}
            createdAt={m.createdAt}
            listeners={(m.reactions ?? []).filter((r) => r.emoji === "🎧")}
            onJoinTogether={() => canInteract && onReactEmoji?.(m, "🎧")}
          />
        ) : null}

        {type === "SNAP" ? <SnapBubble m={m} own={own} /> : null}

        {type === "POST_SHARE" && m.sharedPost ? (
          <Link
            href={`/p/${encodeURIComponent(m.sharedPost.id)}`}
            className="block w-[220px] overflow-hidden rounded-[14px] bg-[var(--z-surface)] text-[var(--z-text)]"
          >
            <div className="relative aspect-square w-full bg-[var(--z-surface-soft)]">
              <MediaFrame
                src={m.sharedPost.imageUrl}
                mediaType={m.sharedPost.mediaType}
                alt={m.sharedPost.caption ?? "Shared post"}
                mode="thumb"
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
            <div className="relative mx-auto aspect-[9/16] h-56 bg-[var(--z-surface-soft)]">
              <MediaFrame
                src={storyPreview.imageUrl}
                mediaType={storyPreview.mediaType}
                alt={
                  type === "STORY_REPLY"
                    ? "Story reply"
                    : (storyPreview.caption ?? "Shared story")
                }
                mode="thumb"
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

        {poll ? (
          <PollCard
            question={poll.question}
            options={poll.options}
            reactions={m.reactions ?? []}
            own={own}
            onVote={(emoji) => canInteract && onReactEmoji?.(m, emoji)}
          />
        ) : null}
        {rps ? (
          <RpsCard
            reactions={m.reactions ?? []}
            own={own}
            onPick={(emoji) => canInteract && onReactEmoji?.(m, emoji)}
            onRematch={onSendText ? () => onSendText(rpsText()) : undefined}
          />
        ) : null}

        {displayText ? (
          <p
            className={[
              "whitespace-pre-wrap break-words",
              own && isTexty ? "" : "text-[var(--z-text)]",
              isMedia ? "px-3 py-2 text-sm" : "",
              type === "STORY_REPLY" || type === "STORY_SHARE"
                ? "rounded-b-[14px] bg-[var(--z-surface)]"
                : "",
              undecryptable
                ? "italic opacity-70"
                : "",
            ].join(" ")}
          >
            {displayText}
            {encrypted && m.decryptedText ? (
              <span
                className={[
                  "ml-1.5 inline-block align-middle text-[10px]",
                  own ? "opacity-70" : "text-[var(--z-muted)]",
                ].join(" ")}
                title="End-to-end encrypted"
              >
                <LockIcon size={10} aria-hidden />
              </span>
            ) : null}
          </p>
        ) : null}

        {m.failed ? (
          <button
            type="button"
            className={[
              "mt-1 text-left text-[11px] font-semibold underline-offset-2 hover:underline",
              isTexty ? "" : "px-3 pb-2",
              own && isTexty ? "" : "text-[var(--z-danger)]",
            ].join(" ")}
            onClick={() => onRetry?.(m)}
          >
            Not delivered. Tap to retry
          </button>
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
          {m.editedAt ? (
            <span
              className={[
                "text-[10px] leading-none",
                own && isTexty
                  ? "opacity-65"
                  : isMedia
                    ? "text-white/80"
                    : "text-[var(--z-muted)]",
              ].join(" ")}
            >
              Edited
            </span>
          ) : null}
          <span
            className={[
              "text-[10px] tabular-nums leading-none",
              own && isTexty
                ? "opacity-75"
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
              delivered={showDelivered || showSeen}
              seen={showSeen}
            />
          ) : null}
        </div>
      </div>

      {canInteract ? (
        <div
          className={[
            "z-msg-tools absolute bottom-1 hidden items-center gap-0.5 md:flex",
            own ? "right-full mr-1.5 flex-row-reverse" : "left-full ml-1.5",
            pickerOpen ? "is-open" : "",
          ].join(" ")}
        >
          <div className="relative">
            <button
              type="button"
              aria-label="React"
              aria-expanded={pickerOpen}
              title="React"
              onClick={() => setPickerOpen((v) => !v)}
              className="z-msg-tool"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <circle cx="12" cy="12" r="9" />
                <path d="M8.5 14.5s1.2 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5h.01M15 9.5h.01" strokeLinecap="round" />
              </svg>
            </button>
            {pickerOpen ? (
              <div
                role="menu"
                aria-label="Quick reactions"
                className={[
                  "z-msg-react-pop absolute bottom-full mb-1.5 flex gap-0.5 rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] p-1 shadow-[var(--z-shadow)]",
                  own ? "right-0" : "left-0",
                ].join(" ")}
                onMouseLeave={() => setPickerOpen(false)}
              >
                {REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    role="menuitem"
                    aria-label={`React ${emoji}`}
                    onClick={() => {
                      setPickerOpen(false);
                      onReactEmoji?.(m, emoji);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 motion-reduce:transform-none"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {onReply ? (
            <button
              type="button"
              aria-label="Reply"
              title="Reply"
              onClick={() => onReply(m)}
              className="z-msg-tool"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
                <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : null}
          <button
            type="button"
            aria-label="More actions"
            title="More"
            onClick={openActions}
            className="z-msg-tool"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
          </button>
        </div>
      ) : null}

      {swipeX > 0 ? (
        <span
          aria-hidden
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-[var(--z-muted)]"
          style={{ opacity: Math.min(1, swipeX / 48) }}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2}>
            <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      ) : null}

      {reactionGroups.length > 0 ? (
        <div
          className={[
            "mt-0.5 flex flex-wrap gap-1",
            own ? "justify-end" : "justify-start",
          ].join(" ")}
        >
          {reactionGroups.map((g) => (
            <button
              key={g.emoji}
              type="button"
              className={[
                "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[12px] leading-none",
                g.mine
                  ? "border-[var(--z-text)] bg-[var(--z-surface-soft)]"
                  : "border-[var(--z-border)] bg-[var(--z-surface)]",
              ].join(" ")}
              aria-label={`${g.emoji} ${g.count}${g.mine ? ", tap to remove yours" : ""}`}
              aria-pressed={g.mine}
              onClick={() => onReactEmoji?.(m, g.emoji)}
            >
              <span>{g.emoji}</span>
              {g.count > 1 ? (
                <span className="text-[10px] text-[var(--z-muted)]">{g.count}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      </div>
    </div>
  );
}

type ThreadMember = ChatUser & {
  lastReadAt?: string | null;
  lastDeliveredAt?: string | null;
};

function SnapBubble({ m, own }: { m: LocalMessage; own: boolean }) {
  const [viewing, setViewing] = useState<{
    url: string;
    text: string | null;
    durationMs: number;
  } | null>(null);
  const [opening, setOpening] = useState(false);
  const [consumed, setConsumed] = useState(false);
  const opened = Boolean(m.snap?.openedAt) || consumed;
  const canOpen = !own && !opened && !m.pending;

  useEffect(() => {
    if (!viewing) return;
    const t = window.setTimeout(() => setViewing(null), viewing.durationMs);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewing(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [viewing]);

  async function open() {
    if (!canOpen || opening) return;
    setOpening(true);
    try {
      const snap = await api.openSnap(m.id);
      setConsumed(true);
      setViewing({
        url: mediaUrl(snap.mediaUrl),
        text: snap.text,
        durationMs: snap.durationMs,
      });
    } catch (err) {
      setConsumed(true);
      toast.error(err instanceof ApiError ? err.message : "Could not open snap");
    } finally {
      setOpening(false);
    }
  }

  const label = own
    ? opened
      ? "Snap opened"
      : "Snap sent"
    : opened
      ? "Snap opened"
      : opening
        ? "Opening…"
        : "Tap to view snap";

  return (
    <>
      <button
        type="button"
        disabled={!canOpen}
        onClick={() => void open()}
        className="flex items-center gap-2 text-left font-semibold disabled:cursor-default"
      >
        <span
          aria-hidden
          className={[
            "h-3.5 w-3.5 shrink-0 rounded-[4px] border-2",
            opened ? "border-current opacity-60" : "border-current bg-current",
          ].join(" ")}
        />
        <span className={opened ? "opacity-70" : ""}>{label}</span>
      </button>
      {viewing ? (
        <Portal>
          <div
            role="dialog"
            aria-label="Snap"
            className="fixed inset-0 z-[300] flex items-center justify-center bg-black"
            onClick={() => setViewing(null)}
          >
            <div className="absolute inset-x-3 top-3 h-1 overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full bg-white"
                style={{
                  animation: `z-snap-progress ${viewing.durationMs}ms linear forwards`,
                }}
              />
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={viewing.url}
              alt="Snap"
              className="max-h-full max-w-full object-contain"
            />
            {viewing.text ? (
              <p className="absolute inset-x-0 top-1/2 bg-black/55 px-4 py-2 text-center text-[17px] font-semibold text-white">
                {viewing.text}
              </p>
            ) : null}
          </div>
          <style>{`@keyframes z-snap-progress { from { width: 0% } to { width: 100% } }`}</style>
        </Portal>
      ) : null}
    </>
  );
}

export function MessageList({
  messages,
  otherUser,
  members,
  viewerId,
  isGroup = false,
  peerLastReadAt,
  peerLastDeliveredAt,
  peerTyping,
  embedded = false,
  hasMore,
  loadingMore,
  onLoadMore,
  header,
  encryptionOn = false,
  onRetry,
  onOpenActions,
  onReactEmoji,
  onReply,
  onSeenInfo,
  onSendText,
}: {
  messages: LocalMessage[];
  otherUser?: OtherUser | null;
  members?: ThreadMember[];
  viewerId?: string;
  isGroup?: boolean;
  peerLastReadAt?: string | null;
  peerLastDeliveredAt?: string | null;
  peerTyping?: boolean;
  embedded?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  header?: ReactNode;
  encryptionOn?: boolean;
  onRetry?: (m: LocalMessage) => void;
  onOpenActions?: (m: LocalMessage) => void;
  onReactEmoji?: (m: LocalMessage, emoji: string) => void;
  onReply?: (m: LocalMessage) => void;
  onSeenInfo?: (m: LocalMessage) => void;
  onSendText?: (text: string) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);
  const primedIds = useRef(new Set<string>());
  const booted = useRef(false);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [stickyDay, setStickyDay] = useState<string | null>(null);
  const [showJump, setShowJump] = useState(false);
  const [seenExact, setSeenExact] = useState(false);
  const [nowTick, setNowTick] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setNowTick((n) => n + 1), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const visibleMessages = messages.filter((m) => {
    if (!m.expiresAt) return true;
    // nowTick forces re-filter when disappear/vanish timers elapse
    void nowTick;
    return new Date(m.expiresAt).getTime() > Date.now();
  });
  const lastId = visibleMessages[visibleMessages.length - 1]?.id;
  const firstId = visibleMessages[0]?.id;

  function jumpTo(messageId: string) {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    el.classList.remove("z-msg-flash");
    void el.offsetWidth;
    el.classList.add("z-msg-flash");
    window.setTimeout(() => el.classList.remove("z-msg-flash"), 1600);
  }

  useEffect(() => {
    if (!stickToBottom.current) return;
    bottomRef.current?.scrollIntoView({
      behavior: visibleMessages.length < 3 ? "auto" : "smooth",
      block: "end",
    });
  }, [lastId, visibleMessages.length, peerTyping]);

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
    for (const m of visibleMessages) primedIds.current.add(m.clientId ?? m.id);
    booted.current = true;
  }, [visibleMessages]);

  const lastOwnId = (() => {
    for (let i = visibleMessages.length - 1; i >= 0; i--) {
      const m = visibleMessages[i];
      if (m?.isOwn && !m.pending && !m.failed) return m.id;
    }
    return null;
  })();

  const readAtMs = peerLastReadAt ? new Date(peerLastReadAt).getTime() : 0;
  const deliveredAtMs = peerLastDeliveredAt
    ? new Date(peerLastDeliveredAt).getTime()
    : 0;

  function readersForMessage(m: LocalMessage): ThreadMember[] {
    if (!isGroup || !members?.length) return [];
    const createdMs = new Date(m.createdAt).getTime();
    return members.filter((mem) => {
      if (!mem.lastReadAt) return false;
      if (viewerId && mem.id === viewerId) return false;
      if (mem.id === m.senderId) return false;
      return new Date(mem.lastReadAt).getTime() >= createdMs;
    });
  }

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
            "z-msg-stage h-full min-h-0 overflow-y-auto px-3 py-4 sm:px-6",
            embedded ? "" : "",
          ].join(" ")}
          onScroll={() => {
            const el = scrollerRef.current;
            if (!el) return;
            const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
            stickToBottom.current = distance < 100;
            setShowJump(distance > el.clientHeight * 0.85);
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

          {visibleMessages.length === 0 && !peerTyping ? (
            <p className="z-fade py-10 text-center text-sm text-[var(--z-muted)]">
              Say hello — messages appear here.
            </p>
          ) : (
            visibleMessages.map((m, i) => {
              const prev = visibleMessages[i - 1];
              const next = visibleMessages[i + 1];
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
              const createdMs = new Date(m.createdAt).getTime();
              const groupReaders =
                isGroup && m.isOwn && m.id === lastOwnId
                  ? readersForMessage(m)
                  : [];
              const showSeen = isGroup
                ? m.isOwn && m.id === lastOwnId && groupReaders.length > 0
                : m.isOwn &&
                  m.id === lastOwnId &&
                  readAtMs > 0 &&
                  createdMs <= readAtMs;
              const showDelivered =
                m.isOwn &&
                m.id === lastOwnId &&
                !showSeen &&
                deliveredAtMs > 0 &&
                createdMs <= deliveredAtMs;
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
                    showDelivered={showDelivered}
                    onOpenMedia={setLightbox}
                    onRetry={onRetry}
                    onOpenActions={onOpenActions}
                    onReactEmoji={onReactEmoji}
                    onSendText={onSendText}
                    onReply={onReply}
                    onJumpTo={jumpTo}
                  />
                  {showSeen && isGroup ? (
                    <button
                      type="button"
                      className="z-msg-seen mb-2 flex w-full items-center justify-end gap-1 pr-1"
                      onClick={() => onSeenInfo?.(m)}
                      title={
                        groupReaders.length === 1
                          ? `Seen by ${groupReaders[0].fullName?.trim() || groupReaders[0].username}`
                          : `Seen by ${groupReaders.length}`
                      }
                    >
                      <span className="flex -space-x-1.5">
                        {groupReaders.slice(0, 3).map((r) => (
                          <Avatar
                            key={r.id}
                            src={r.avatarUrl}
                            name={r.fullName?.trim() || r.username}
                            size="sm"
                            className="!h-4 !w-4 ring-2 ring-[var(--z-bg)]"
                          />
                        ))}
                      </span>
                      {groupReaders.length > 3 ? (
                        <span className="text-[10px] font-medium text-[var(--z-muted)]">
                          +{groupReaders.length - 3}
                        </span>
                      ) : null}
                    </button>
                  ) : showSeen && peerLastReadAt ? (
                    <button
                      type="button"
                      className="z-msg-seen mb-2 block w-full pr-1 text-right text-[11px] font-medium text-[var(--z-muted)] hover:text-[var(--z-text)]"
                      onClick={() => {
                        if (onSeenInfo) onSeenInfo(m);
                        else setSeenExact((v) => !v);
                      }}
                      title="Seen details"
                    >
                      {formatSeenLabel(peerLastReadAt, seenExact)}
                      <span className="sr-only">{nowTick}</span>
                    </button>
                  ) : showDelivered ? (
                    <p className="z-msg-seen mb-2 pr-1 text-right text-[11px] font-medium text-[var(--z-muted)]">
                      Delivered
                    </p>
                  ) : null}
                </div>
              );
            })
          )}

          {peerTyping ? (
            <TypingDots
              name={
                isGroup
                  ? "Someone"
                  : otherUser?.fullName?.trim() || otherUser?.username
              }
              avatar={otherUser}
            />
          ) : null}
          {encryptionOn ? (
            <p className="mx-auto mb-2 flex max-w-xs items-start justify-center gap-1.5 rounded-full bg-[var(--z-accent-soft)] px-3 py-1.5 text-center text-[11px] leading-snug text-[var(--z-muted)]">
              <LockIcon size={12} className="mt-0.5 shrink-0" aria-hidden />
              <span>Messages and calls are end-to-end encrypted. Only people in this chat can read them.</span>
            </p>
          ) : null}
          <div ref={bottomRef} className="h-1" />
        </div>

        {showJump ? (
          <button
            type="button"
            className="absolute bottom-3 right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-text)] shadow-[var(--z-shadow)] transition-transform hover:scale-105"
            aria-label="Jump to latest"
            onClick={() => {
              stickToBottom.current = true;
              setShowJump(false);
              bottomRef.current?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
            </svg>
          </button>
        ) : null}
      </div>

      <MediaLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
}
