"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ApiError, api } from "@/lib/api";
import { cacheInvalidate } from "@/lib/query-cache";
import type { StoryItem, StorySticker, StoryTrayGroup } from "@/lib/types";
import { LikersModal } from "@/components/feed/likers-modal";
import { HeartIcon } from "@/components/feed/post-icons";
import { MediaFrame } from "@/components/media/media-frame";
import { MusicChip } from "@/components/music/music-chip";
import { Avatar } from "@/components/profile/avatar";
import { PromptDialog } from "@/components/ui/confirm-dialog";
import { Portal } from "@/components/ui/portal";
import { useAutoMusic } from "@/hooks/use-auto-music";
import { storyCaptionText } from "@/lib/media-aspect";
import { useEscapeLayer } from "@/lib/escape-stack";
import { ShareStoryModal } from "./share-story-modal";
import { StoryPoll } from "./story-poll";
import { AddYoursSticker } from "./add-yours-sticker";
import {
  DrawingLayer,
  StickerVisual,
  isPositioned,
  placementStyle,
} from "./canvas/sticker-visual";

/** Compact age like Instagram: "3h", "12m", "now". */
function storyAge(createdAt: string): string {
  const mins = Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000);
  if (!Number.isFinite(mins) || mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h`;
}

/** How long an image story stays on screen. */
const IMAGE_STORY_MS = 5000;

type Sheet = "viewers" | "likes" | "more" | "share" | null;

export function StoryViewer({
  groups,
  startGroupIndex,
  onClose,
  onAddYours,
}: {
  groups: StoryTrayGroup[];
  startGroupIndex: number;
  onClose: () => void;
  /** "Add yours" tapped: parent closes the viewer and opens the composer. */
  onAddYours?: (seed: { rootId: string; prompt: string }) => void;
}) {
  const [groupIdx, setGroupIdx] = useState(startGroupIndex);
  const [itemIdx, setItemIdx] = useState(0);
  const [localItems, setLocalItems] = useState<Record<string, StoryItem>>({});
  const [sheet, setSheet] = useState<Sheet>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replySent, setReplySent] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [holding, setHolding] = useState(false);
  const [keyPaused, setKeyPaused] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const [barMs, setBarMs] = useState(IMAGE_STORY_MS);
  const [barKey, setBarKey] = useState(0);
  const [likeBurst, setLikeBurst] = useState(false);
  const [highlightPromptOpen, setHighlightPromptOpen] = useState(false);
  /** Video-only stories: native audio starts muted until the user taps unmute. */
  const [videoMuted, setVideoMuted] = useState(true);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const remainingRef = useRef(IMAGE_STORY_MS);
  const wasPausedRef = useRef(false);
  const swipeRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const group = groups[groupIdx];
  const baseItem = group?.items[itemIdx];
  const item = baseItem
    ? (localItems[baseItem.id] ?? baseItem)
    : undefined;
  const isVideo = item?.mediaType === "VIDEO";
  const overlayOpen = sheet !== null || highlightPromptOpen;
  const paused =
    overlayOpen ||
    holding ||
    keyPaused ||
    replyFocused ||
    reply.trim().length > 0;
  const storyMusic = item?.stickers?.find(
    (s): s is Extract<StorySticker, { type: "music" }> => s.type === "music",
  );
  const musicUrl = storyMusic?.url?.trim() || null;
  const captionText = storyCaptionText(item?.caption, storyMusic?.title);
  const song = useAutoMusic(
    `story:${item?.id ?? "none"}`,
    musicUrl,
    Boolean(item) && Boolean(musicUrl) && !paused,
  );
  const hasPlayableMusic = Boolean(musicUrl);
  const showSoundToggle = hasPlayableMusic || isVideo;
  const soundMuted = hasPlayableMusic
    ? !song.soundOn || song.blocked
    : videoMuted;

  useEffect(() => {
    setVideoMuted(true);
  }, [item?.id]);

  function toggleStorySound() {
    if (hasPlayableMusic) {
      song.toggleSound();
      return;
    }
    if (isVideo) setVideoMuted((m) => !m);
  }

  const prevGroup = groupIdx > 0 ? groups[groupIdx - 1] : null;
  const nextGroup =
    groupIdx < groups.length - 1 ? groups[groupIdx + 1] : null;

  const patchItem = useCallback((id: string, patch: Partial<StoryItem>) => {
    setLocalItems((prev) => {
      const cur =
        prev[id] ??
        groups.flatMap((g) => g.items).find((s) => s.id === id);
      if (!cur) return prev;
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  }, [groups]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  /** Manual taps / keys always move; timer only advances when not paused. */
  const goNext = useCallback(
    (manual = false) => {
      if (!manual && paused) return;
      const g = groups[groupIdx];
      if (!g) {
        onCloseRef.current();
        return;
      }
      if (itemIdx < g.items.length - 1) {
        setItemIdx((i) => i + 1);
        return;
      }
      if (groupIdx < groups.length - 1) {
        setGroupIdx((idx) => idx + 1);
        setItemIdx(0);
        return;
      }
      onCloseRef.current();
    },
    [groups, groupIdx, itemIdx, paused],
  );

  const goPrev = useCallback(() => {
    if (itemIdx > 0) {
      setItemIdx((i) => i - 1);
      return;
    }
    if (groupIdx > 0) {
      const prev = groups[groupIdx - 1];
      if (!prev) return;
      setGroupIdx((idx) => idx - 1);
      setItemIdx(Math.max(0, prev.items.length - 1));
    }
  }, [groups, groupIdx, itemIdx]);

  const jumpGroup = useCallback((idx: number) => {
    if (idx < 0 || idx >= groups.length) return;
    setGroupIdx(idx);
    setItemIdx(0);
  }, [groups.length]);

  useEffect(() => {
    setReply("");
    setReplySent(false);
    setKeyPaused(false);
    remainingRef.current = IMAGE_STORY_MS;
    setBarMs(IMAGE_STORY_MS);
    setBarKey((k) => k + 1);
  }, [item?.id]);

  useEffect(() => {
    if (!item || paused) return;
    void api.viewStory(item.id).catch(() => undefined);
  }, [item?.id, paused]);

  // Resume progress bar from remaining time after a pause.
  useEffect(() => {
    if (wasPausedRef.current && !paused && !isVideo) {
      setBarMs(Math.max(120, remainingRef.current));
      setBarKey((k) => k + 1);
    }
    wasPausedRef.current = paused;
  }, [paused, isVideo]);

  useEffect(() => {
    if (!item || isVideo || paused) return;
    const started = Date.now();
    const t = window.setTimeout(() => goNext(false), remainingRef.current);
    return () => {
      window.clearTimeout(t);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - started),
      );
    };
  }, [item?.id, isVideo, goNext, paused]);

  useEscapeLayer(true, () => {
    if (sheet) setSheet(null);
    else onCloseRef.current();
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (replyFocused) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable='true']")) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext(true);
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
      if (e.key === " " || e.key.toLowerCase() === "k") {
        e.preventDefault();
        setKeyPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [goNext, goPrev, replyFocused]);

  async function toggleLike() {
    if (!item || item.isOwn || likeBusy) return;
    setLikeBusy(true);
    const next = !item.likedByViewer;
    if (next) {
      setLikeBurst(true);
      window.setTimeout(() => setLikeBurst(false), 650);
    }
    patchItem(item.id, {
      likedByViewer: next,
      likesCount: Math.max(0, (item.likesCount ?? 0) + (next ? 1 : -1)),
    });
    try {
      const res = next
        ? await api.likeStory(item.id)
        : await api.unlikeStory(item.id);
      patchItem(item.id, {
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      });
    } catch {
      patchItem(item.id, {
        likedByViewer: item.likedByViewer,
        likesCount: item.likesCount,
      });
    } finally {
      setLikeBusy(false);
    }
  }

  async function sendReply() {
    if (!item || item.isOwn || replyBusy) return;
    const text = reply.trim();
    if (!text) return;
    setReplyBusy(true);
    try {
      await api.replyToStory(item.id, text);
      setReply("");
      setReplySent(true);
      setReplyFocused(false);
      showToast("Reply sent");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not send reply");
    } finally {
      setReplyBusy(false);
    }
  }

  async function muteStories() {
    if (!group || actionBusy) return;
    setActionBusy(true);
    try {
      await api.muteUser(group.user.username, { muteStories: true });
      cacheInvalidate("stories:tray");
      setSheet(null);
      showToast(`Muted @${group.user.username}'s stories`);
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not mute");
    } finally {
      setActionBusy(false);
    }
  }

  async function shareToStory() {
    if (!item || item.isOwn || actionBusy) return;
    setActionBusy(true);
    try {
      await api.reshareStory(item.id);
      cacheInvalidate("stories:tray");
      setSheet(null);
      showToast("Added to your story");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not share");
    } finally {
      setActionBusy(false);
    }
  }

  async function copyLink() {
    if (!item || !group) return;
    const url = `${window.location.origin}/story/${group.user.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied");
    } catch {
      showToast("Could not copy link");
    }
    setSheet(null);
  }

  function onSwipeStart(e: ReactPointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipeRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  }

  function onSwipeEnd(e: ReactPointerEvent) {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || overlayOpen) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const dt = Date.now() - start.t;
    if (dt > 600) return;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (dx < 0) goNext(true);
    else goPrev();
  }

  if (!group || !item) return null;

  const viewsLabel =
    typeof item.viewsCount === "number"
      ? `${item.viewsCount.toLocaleString()} ${item.viewsCount === 1 ? "view" : "views"}`
      : null;
  const likesLabel =
    typeof item.likesCount === "number" && item.likesCount > 0
      ? `${item.likesCount.toLocaleString()} ${item.likesCount === 1 ? "like" : "likes"}`
      : null;

  return (
    <Portal>
      <div
        className="z-story-viewer fixed inset-0 z-[190] flex items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label={`Story from @${group.user.username}`}
      >
        <button
          type="button"
          className="absolute inset-0 bg-black/92 backdrop-blur-sm"
          aria-label="Close stories"
          onClick={onClose}
        />

        {/* Desktop: previous person */}
        {prevGroup ? (
          <button
            type="button"
            className="z-story-peer absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-center gap-2 rounded-[22px] p-2.5 text-white/70 transition hover:bg-white/10 hover:text-white lg:flex"
            onClick={() => jumpGroup(groupIdx - 1)}
            aria-label={`View @${prevGroup.user.username}'s story`}
          >
            <span className="relative">
              <Avatar
                src={prevGroup.user.avatarUrl}
                name={prevGroup.user.username}
                size="md"
                className="!h-14 !w-14 opacity-70 ring-2 ring-white/25"
              />
              <span className="absolute -left-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 backdrop-blur">
                <ChevronIcon dir="left" />
              </span>
            </span>
            <span className="max-w-[72px] truncate text-[11px] font-medium">
              {prevGroup.user.username}
            </span>
          </button>
        ) : null}

        {/* Desktop: next person */}
        {nextGroup ? (
          <button
            type="button"
            className="z-story-peer absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-center gap-2 rounded-[22px] p-2.5 text-white/70 transition hover:bg-white/10 hover:text-white lg:flex"
            onClick={() => jumpGroup(groupIdx + 1)}
            aria-label={`View @${nextGroup.user.username}'s story`}
          >
            <span className="relative">
              <Avatar
                src={nextGroup.user.avatarUrl}
                name={nextGroup.user.username}
                size="md"
                className="!h-14 !w-14 opacity-70 ring-2 ring-white/25"
              />
              <span className="absolute -right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 backdrop-blur">
                <ChevronIcon dir="right" />
              </span>
            </span>
            <span className="max-w-[72px] truncate text-[11px] font-medium">
              {nextGroup.user.username}
            </span>
          </button>
        ) : null}

        {/* Story frame */}
        <div
          className="relative z-10 flex h-[min(96dvh,900px)] w-full max-w-[min(100vw,420px)] flex-col overflow-hidden bg-black shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)] sm:rounded-[28px] sm:ring-1 sm:ring-white/10"
          onPointerDown={onSwipeStart}
          onPointerUp={onSwipeEnd}
          onPointerCancel={() => {
            swipeRef.current = null;
          }}
        >
          {/* Top chrome */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/60 via-black/25 to-transparent px-3.5 pb-12 pt-3.5">
            <div className="mb-2.5 flex gap-1">
              {group.items.map((s, i) => (
                <div
                  key={s.id}
                  className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25"
                >
                  {i === itemIdx && !isVideo ? (
                    <div
                      key={`${item.id}-${barKey}`}
                      className="z-story-progress h-full rounded-full bg-white"
                      style={{
                        animationDuration: `${barMs}ms`,
                        animationPlayState: paused ? "paused" : "running",
                      }}
                    />
                  ) : (
                    <div
                      className={[
                        "h-full rounded-full bg-white transition-[width] duration-150",
                        i < itemIdx ? "w-full" : "w-0",
                      ].join(" ")}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="pointer-events-auto flex items-center gap-2.5">
              <Link
                href={`/${group.user.username}`}
                className="flex min-w-0 flex-1 items-center gap-2.5"
                onClick={(e) => e.stopPropagation()}
              >
                <Avatar
                  src={group.user.avatarUrl}
                  name={group.user.username}
                  size="sm"
                  className="!h-8 !w-8 ring-2 ring-white/80"
                />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-white">
                    {group.user.username}
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-white/70">
                    <span>{storyAge(item.createdAt)}</span>
                    {item.closeFriendsOnly ? (
                      <span className="rounded-full bg-emerald-600/90 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-white">
                        Close friends
                      </span>
                    ) : null}
                  </span>
                </span>
              </Link>

              {paused && !overlayOpen ? (
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                  Paused
                </span>
              ) : null}

              <div className="flex shrink-0 items-center gap-0.5">
                {showSoundToggle ? (
                  <button
                    type="button"
                    aria-label={soundMuted ? "Unmute" : "Mute"}
                    aria-pressed={!soundMuted}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStorySound();
                    }}
                  >
                    <SoundIcon muted={soundMuted} />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label={keyPaused ? "Resume" : "Pause"}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
                  onClick={(e) => {
                    e.stopPropagation();
                    setKeyPaused((p) => !p);
                  }}
                >
                  {keyPaused ? <PlayIcon /> : <PauseIcon />}
                </button>
                {!item.isOwn ? (
                  <button
                    type="button"
                    aria-label="More options"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSheet("more");
                    }}
                  >
                    <MoreIcon />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/15"
                  onClick={onClose}
                >
                  <CloseIcon />
                </button>
              </div>
            </div>
          </div>

          {/* Media */}
          <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
            <MediaFrame
              key={item.id}
              src={item.imageUrl}
              mediaType={item.mediaType}
              alt={item.caption ?? "Story"}
              mode="story"
              autoPlay={!paused}
              /* Music overlay owns audio — keep video silent. Otherwise honor unmute. */
              muted={hasPlayableMusic ? true : videoMuted}
              loop={false}
              controls={false}
              onEnded={isVideo && !paused ? () => goNext(false) : undefined}
              className="z-story-media"
            />

            {likeBurst ? (
              <div className="pointer-events-none absolute inset-0 z-[8] flex items-center justify-center">
                <span className="z-story-heart-burst text-[#ff3040]">
                  <HeartIcon filled size={88} />
                </span>
              </div>
            ) : null}

            {keyPaused && !holding && !overlayOpen ? (
              <button
                type="button"
                className="absolute inset-0 z-[5] flex items-center justify-center bg-black/25"
                aria-label="Resume story"
                onClick={(e) => {
                  e.stopPropagation();
                  setKeyPaused(false);
                }}
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/45 text-white shadow-lg backdrop-blur-md">
                  <PlayIcon large />
                </span>
              </button>
            ) : null}

            {storyMusic && !isPositioned(storyMusic) ? (
              <MusicChip
                className="absolute inset-x-3 top-[4.75rem] z-[12]"
                title={storyMusic.title}
                playing={song.playing}
                soundOn={hasPlayableMusic ? song.soundOn : false}
                blocked={hasPlayableMusic ? song.blocked : true}
                onToggleSound={
                  hasPlayableMusic ? toggleStorySound : () => undefined
                }
              />
            ) : null}

            {item.stickers?.some(isPositioned) || item.stickers?.some((s) => s.type === "drawing") ? (
              <div
                className="pointer-events-none absolute inset-0 z-[4]"
                style={{ containerType: "inline-size" }}
              >
                {item.stickers.map((s, i) => {
                  if (s.type === "drawing") {
                    return <DrawingLayer key={`d${i}`} strokes={s.strokes} />;
                  }
                  if (!isPositioned(s)) return null;
                  const interactiveChild =
                    s.type === "poll" ? (
                      <StoryPoll
                        storyId={item.id}
                        stickerIndex={i}
                        question={s.question}
                        options={s.options}
                        isOwn={Boolean(item.isOwn)}
                      />
                    ) : s.type === "add_yours" ? (
                      <AddYoursSticker
                        prompt={s.prompt}
                        rootId={s.rootId ?? item.id}
                        summary={item.addYours}
                        isOwn={Boolean(item.isOwn)}
                        onAdd={() => onAddYours?.({ rootId: s.rootId ?? item.id, prompt: s.prompt })}
                        onOpenChain={() => onCloseRef.current()}
                      />
                    ) : null;
                  return (
                    <div
                      key={`${item.id}:p${i}`}
                      style={{
                        ...placementStyle(s),
                        pointerEvents: interactiveChild ? "auto" : undefined,
                      }}
                    >
                      {interactiveChild ??
                        (s.type === "music" && hasPlayableMusic ? (
                          <button
                            type="button"
                            className="pointer-events-auto"
                            aria-label={song.soundOn ? "Mute music" : "Play music"}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleStorySound();
                            }}
                          >
                            <StickerVisual sticker={s} />
                          </button>
                        ) : (
                          <StickerVisual sticker={s} interactive />
                        ))}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {item.stickers?.length ? (
              <div className="pointer-events-none absolute inset-0 z-[4] flex flex-col items-center justify-center gap-2 p-6">
                {item.stickers.map((s, i) => {
                  if (isPositioned(s) || s.type === "drawing") return null;
                  if (s.type === "text") {
                    return (
                      <span
                        key={i}
                        className="rounded-lg bg-black/45 px-3 py-1.5 text-center text-lg font-bold text-white shadow"
                      >
                        {s.text}
                      </span>
                    );
                  }
                  if (s.type === "mention") {
                    return (
                      <span
                        key={i}
                        className="rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-black"
                      >
                        @{s.username}
                      </span>
                    );
                  }
                  if (s.type === "add_yours") {
                    const rootId = s.rootId ?? item.id;
                    return (
                      <AddYoursSticker
                        key={`${item.id}:${i}`}
                        prompt={s.prompt}
                        rootId={rootId}
                        summary={item.addYours}
                        isOwn={Boolean(item.isOwn)}
                        onAdd={() => onAddYours?.({ rootId, prompt: s.prompt })}
                        onOpenChain={() => onCloseRef.current()}
                      />
                    );
                  }
                  if (s.type === "poll") {
                    return (
                      <StoryPoll
                        key={`${item.id}:${i}`}
                        storyId={item.id}
                        stickerIndex={i}
                        question={s.question}
                        options={s.options}
                        isOwn={Boolean(item.isOwn)}
                      />
                    );
                  }
                  return null;
                })}
              </div>
            ) : null}

            {/* Tap zones — left 30% previous, right 70% next (Instagram-like) */}
            {!keyPaused ? (
              <>
                <button
                  type="button"
                  className="absolute inset-y-0 left-0 z-[3] w-[30%]"
                  aria-label="Previous"
                  onPointerDown={(e) => {
                    if (e.pointerType !== "touch") return;
                    setHolding(true);
                  }}
                  onPointerUp={() => setHolding(false)}
                  onPointerLeave={() => setHolding(false)}
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 z-[3] w-[70%]"
                  aria-label="Next"
                  onPointerDown={(e) => {
                    if (e.pointerType !== "touch") return;
                    setHolding(true);
                  }}
                  onPointerUp={() => setHolding(false)}
                  onPointerLeave={() => setHolding(false)}
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext(true);
                  }}
                />
              </>
            ) : null}

            {/* Hold anywhere (desktop) to pause */}
            <div
              className="absolute inset-0 z-[2]"
              onPointerDown={(e) => {
                if (e.pointerType === "touch") return;
                if ((e.target as HTMLElement).closest("button, a, input, form"))
                  return;
                setHolding(true);
              }}
              onPointerUp={() => setHolding(false)}
              onPointerLeave={() => setHolding(false)}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (!item.isOwn) void toggleLike();
              }}
            />

            {captionText ? (
              <p className="pointer-events-none absolute inset-x-0 bottom-[4.5rem] z-[5] bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-10 text-[14px] leading-snug text-white">
                {captionText}
              </p>
            ) : null}

            {/* Bottom actions */}
            <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-14">
              {item.isOwn ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-sm text-white">
                    {viewsLabel ? (
                      <button
                        type="button"
                        className="font-semibold hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSheet("viewers");
                        }}
                      >
                        {viewsLabel}
                      </button>
                    ) : (
                      <span className="text-white/70">No views yet</span>
                    )}
                    {likesLabel ? (
                      <button
                        type="button"
                        className="font-semibold hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSheet("likes");
                        }}
                      >
                        {likesLabel}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="rounded-full border border-white/35 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSheet("share");
                      }}
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      className="rounded-full px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHighlightPromptOpen(true);
                      }}
                    >
                      Highlight
                    </button>
                    <button
                      type="button"
                      className="rounded-full px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20"
                      onClick={(e) => {
                        e.stopPropagation();
                        void api.deleteStory(item.id).then(() => {
                          cacheInvalidate("stories:tray");
                          onClose();
                        });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <form
                    className="flex min-w-0 flex-1 items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendReply();
                    }}
                  >
                    <input
                      type="text"
                      value={reply}
                      maxLength={2200}
                      placeholder={
                        replySent
                          ? "Reply sent"
                          : `Reply to @${group.user.username}…`
                      }
                      className="h-12 min-w-0 flex-1 rounded-full border border-white/25 bg-white/10 px-5 text-sm text-white placeholder:text-white/55 outline-none backdrop-blur-md transition focus:border-white/60 focus:bg-white/15"
                      onFocus={() => setReplyFocused(true)}
                      onBlur={() => setReplyFocused(false)}
                      onChange={(e) => setReply(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    {reply.trim() ? (
                      <button
                        type="submit"
                        disabled={replyBusy}
                        className="shrink-0 rounded-full bg-white px-3.5 py-2 text-sm font-semibold text-black disabled:opacity-50"
                      >
                        {replyBusy ? "…" : "Send"}
                      </button>
                    ) : null}
                  </form>
                  <button
                    type="button"
                    aria-label={item.likedByViewer ? "Unlike" : "Like"}
                    disabled={likeBusy}
                    className={[
                      "inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md transition active:scale-90",
                      item.likedByViewer ? "text-[#ff3040]" : "text-white",
                    ].join(" ")}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleLike();
                    }}
                  >
                    <HeartIcon filled={Boolean(item.likedByViewer)} size={24} />
                  </button>
                  <button
                    type="button"
                    aria-label="Send story"
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSheet("share");
                    }}
                  >
                    <SendIcon />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile peer skip chevrons */}
          <div className="pointer-events-none absolute inset-y-0 left-0 right-0 z-[6] flex items-center justify-between px-1 lg:hidden">
            {groupIdx > 0 || itemIdx > 0 ? (
              <button
                type="button"
                className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white/90 backdrop-blur-sm"
                aria-label="Previous"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
              >
                <ChevronIcon dir="left" />
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white/90 backdrop-blur-sm"
              aria-label="Next"
              onClick={(e) => {
                e.stopPropagation();
                goNext(true);
              }}
            >
              <ChevronIcon dir="right" />
            </button>
          </div>
        </div>

        <p className="pointer-events-none absolute bottom-3 left-1/2 z-20 hidden -translate-x-1/2 text-[11px] text-white/40 md:block">
          ← → navigate · Space pause · Esc close
        </p>

        {toast ? (
          <div className="pointer-events-none absolute bottom-10 left-1/2 z-30 -translate-x-1/2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-black shadow-lg">
            {toast}
          </div>
        ) : null}
      </div>

      {sheet === "more" ? (
        <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/55 p-3 sm:items-center">
          <button
            type="button"
            className="absolute inset-0"
            aria-label="Close menu"
            onClick={() => setSheet(null)}
          />
          <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-[28px] border border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-text)] shadow-[var(--z-shadow-lift)]">
            <p className="border-b border-[var(--z-border)] px-4 py-3 text-center text-sm font-semibold">
              Story options
            </p>
            <button
              type="button"
              disabled={actionBusy}
              className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-sm font-medium hover:bg-[var(--z-surface-soft)] disabled:opacity-50"
              onClick={() => void shareToStory()}
            >
              Share to your story
            </button>
            <button
              type="button"
              className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-sm font-medium hover:bg-[var(--z-surface-soft)]"
              onClick={() => setSheet("share")}
            >
              Send to…
            </button>
            <button
              type="button"
              className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-sm font-medium hover:bg-[var(--z-surface-soft)]"
              onClick={() => void copyLink()}
            >
              Copy link
            </button>
            <button
              type="button"
              disabled={actionBusy}
              className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-sm font-medium text-[var(--z-danger)] hover:bg-[var(--z-surface-soft)] disabled:opacity-50"
              onClick={() => void muteStories()}
            >
              Mute stories from @{group.user.username}
            </button>
            <button
              type="button"
              className="block w-full px-4 py-3.5 text-sm text-[var(--z-muted)] hover:bg-[var(--z-surface-soft)]"
              onClick={() => setSheet(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <ShareStoryModal
        open={sheet === "share"}
        storyId={item.id}
        onClose={() => setSheet(null)}
      />
      <LikersModal
        open={sheet === "viewers"}
        title="Views"
        sourceKey={`viewers:${item.id}`}
        onClose={() => setSheet(null)}
        load={() => api.storyViewers(item.id)}
        layer="story"
      />
      <LikersModal
        open={sheet === "likes"}
        title="Likes"
        sourceKey={`likes:${item.id}`}
        onClose={() => setSheet(null)}
        load={() => api.storyLikers(item.id)}
        layer="story"
      />
      <PromptDialog
        open={highlightPromptOpen}
        title="Add to highlight"
        description="Enter a new or existing highlight title."
        placeholder="Highlights"
        initialValue="Highlights"
        maxLength={40}
        confirmLabel="Save"
        onCancel={() => setHighlightPromptOpen(false)}
        onConfirm={(name) => {
          setHighlightPromptOpen(false);
          if (!name.trim()) return;
          void (async () => {
            const list = await api.listHighlights();
            let highlight =
              list.find(
                (h) => h.title.toLowerCase() === name.trim().toLowerCase(),
              ) ?? null;
            if (!highlight) {
              highlight = await api.createHighlight(name.trim());
            }
            await api.addStoryToHighlight(highlight.id, item.id);
            showToast("Added to highlight");
          })().catch(() => showToast("Could not add highlight"));
        }}
      />
    </Portal>
  );
}

function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {dir === "left" ? (
        <path d="M15 6 9 12l6 6" />
      ) : (
        <path d="m9 6 6 6-6 6" />
      )}
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
      {muted ? (
        <path
          d="M16 9l5 5m0-5l-5 5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function PlayIcon({ large }: { large?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={large ? "h-8 w-8 translate-x-0.5" : "h-4 w-4 translate-x-px"}
      fill="currentColor"
    >
      <path d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}
