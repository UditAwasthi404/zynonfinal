"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { cacheInvalidate } from "@/lib/query-cache";
import type { StoryItem, StorySticker, StoryTrayGroup } from "@/lib/types";
import { LikersModal } from "@/components/feed/likers-modal";
import { HeartIcon } from "@/components/feed/post-icons";
import { MediaFrame } from "@/components/media/media-frame";
import { MusicChip } from "@/components/music/music-chip";
import { useAutoMusic } from "@/hooks/use-auto-music";
import { storyCaptionText } from "@/lib/media-aspect";
import { Portal } from "@/components/ui/portal";
import { ShareStoryModal } from "./share-story-modal";
import { StoryPoll } from "./story-poll";
import { useEscapeLayer } from "@/lib/escape-stack";
import { AddYoursSticker } from "./add-yours-sticker";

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
  // Space / K toggles pause from the keyboard (like video players).
  const [keyPaused, setKeyPaused] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const group = groups[groupIdx];
  const baseItem = group?.items[itemIdx];
  const item = baseItem
    ? (localItems[baseItem.id] ?? baseItem)
    : undefined;
  const isVideo = item?.mediaType === "VIDEO";
  const paused =
    sheet !== null ||
    holding ||
    keyPaused ||
    replyFocused ||
    reply.trim().length > 0;
  const storyMusic = item?.stickers?.find(
    (s): s is Extract<StorySticker, { type: "music" }> => s.type === "music",
  );
  // Song plays while this story is shown; switches / stops on next & close.
  const captionText = storyCaptionText(item?.caption, storyMusic?.title);
  const song = useAutoMusic(
    `story:${item?.id ?? "none"}`,
    storyMusic?.url ?? null,
    Boolean(item) && !paused,
  );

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

  const goNext = useCallback(() => {
    if (paused) return;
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
  }, [groups, groupIdx, itemIdx, paused]);

  const goPrev = useCallback(() => {
    if (paused) return;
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
  }, [groups, groupIdx, itemIdx, paused]);

  useEffect(() => {
    setReply("");
    setReplySent(false);
    setKeyPaused(false);
  }, [item?.id]);

  useEffect(() => {
    if (!item || paused) return;
    void api.viewStory(item.id).catch(() => undefined);
  }, [item?.id, paused]);

  // Image stories advance after 5s of *visible* time: pausing (hold, reply,
  // sheets) keeps the remaining time instead of restarting the countdown, so
  // the progress bar and the timer stay in sync.
  const remainingRef = useRef(IMAGE_STORY_MS);
  useEffect(() => {
    remainingRef.current = IMAGE_STORY_MS;
  }, [item?.id]);
  useEffect(() => {
    if (!item || isVideo || paused) return;
    const started = Date.now();
    const t = window.setTimeout(() => goNext(), remainingRef.current);
    return () => {
      window.clearTimeout(t);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - started),
      );
    };
  }, [item?.id, isVideo, goNext, paused]);

  // Escape closes the options sheet first, then the viewer (stack-aware, so
  // a likers/share modal on top closes on its own).
  useEscapeLayer(true, () => {
    if (sheet) setSheet(null);
    else onCloseRef.current();
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (replyFocused) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, [contenteditable='true']")) return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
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
  }, [goNext, goPrev, sheet, replyFocused]);

  async function toggleLike() {
    if (!item || item.isOwn || likeBusy) return;
    setLikeBusy(true);
    const next = !item.likedByViewer;
    patchItem(item.id, {
      likedByViewer: next,
      likesCount: Math.max(
        0,
        (item.likesCount ?? 0) + (next ? 1 : -1),
      ),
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
      <div className="fixed inset-0 z-[190] flex items-center justify-center bg-black/90 p-3">
        <button
          type="button"
          className="absolute inset-0"
          aria-label="Close"
          onClick={onClose}
        />
        {/* Instagram story frame: always 9:16, media cover-fills it. */}
        <div className="relative z-10 flex aspect-[9/16] h-[min(92dvh,820px)] max-w-full flex-col overflow-hidden rounded-[var(--z-radius)] bg-black">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/60 to-transparent px-3 pb-8 pt-3">
          <div className="mb-2 flex gap-1">
            {group.items.map((s, i) => (
              <div
                key={s.id}
                className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                {i === itemIdx && !isVideo ? (
                  <div
                    key={item.id}
                    className="z-story-progress h-full bg-white"
                    style={{
                      animationDuration: `${IMAGE_STORY_MS}ms`,
                      animationPlayState: paused ? "paused" : "running",
                    }}
                  />
                ) : (
                  <div
                    className={[
                      "h-full bg-white",
                      i <= itemIdx ? "w-full" : "w-0",
                    ].join(" ")}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="pointer-events-auto flex items-center justify-between gap-2 text-sm text-white">
            <p className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium">@{group.user.username}</span>
              <span className="shrink-0 text-xs text-white/70">
                {storyAge(item.createdAt)}
              </span>
              {keyPaused ? (
                <span className="shrink-0 text-xs text-white/80" aria-live="polite">
                  Paused
                </span>
              ) : null}
              {item.closeFriendsOnly ? (
                <span
                  className="shrink-0 rounded-full bg-[#0b7a2e] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                  title="Only close friends can see this"
                >
                  Close friends
                </span>
              ) : null}
            </p>
            <div className="flex items-center gap-1">
              {!item.isOwn ? (
                <button
                  type="button"
                  aria-label="More options"
                  className="px-2 text-lg leading-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSheet("more");
                  }}
                >
                  ⋯
                </button>
              ) : null}
              <button type="button" onClick={onClose} className="px-2 text-lg">
                ×
              </button>
            </div>
          </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
            <MediaFrame
              key={item.id}
              src={item.imageUrl}
              mediaType={item.mediaType}
              alt={item.caption ?? "Story"}
              mode="story"
              autoPlay={!paused}
              muted
              loop={false}
              controls={false}
              onEnded={isVideo && !paused ? goNext : undefined}
            />
            {storyMusic ? (
              <MusicChip
                className="absolute inset-x-3 top-16 z-[6]"
                title={storyMusic.title}
                playing={song.playing}
                soundOn={song.soundOn}
                blocked={song.blocked}
                onToggleSound={song.toggleSound}
              />
            ) : null}
            {item.stickers?.length ? (
              <div className="pointer-events-none absolute inset-0 z-[4] flex flex-col items-center justify-center gap-2 p-6">
                {item.stickers.map((s, i) => {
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
            <button
              type="button"
              className="absolute inset-y-0 left-0 w-1/3"
              aria-label="Previous"
              onPointerDown={() => setHolding(true)}
              onPointerUp={() => setHolding(false)}
              onPointerLeave={() => setHolding(false)}
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 w-1/3"
              aria-label="Next"
              onPointerDown={() => setHolding(true)}
              onPointerUp={() => setHolding(false)}
              onPointerLeave={() => setHolding(false)}
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
            />
            {captionText ? (
              <p className="pointer-events-none absolute inset-x-0 bottom-24 bg-gradient-to-t from-black/70 to-transparent px-4 pb-2 pt-8 text-sm text-white">
                {captionText}
              </p>
            ) : null}

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 pb-3 pt-10">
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
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="rounded-full border border-white/40 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSheet("share");
                      }}
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      className="text-sm text-white/80 hover:text-white"
                      onClick={(e) => {
                        e.stopPropagation();
                        const name = window.prompt(
                          "Highlight title (new or existing name)",
                          "Highlights",
                        );
                        if (!name?.trim()) return;
                        void (async () => {
                          const list = await api.listHighlights();
                          let highlight =
                            list.find(
                              (h) =>
                                h.title.toLowerCase() ===
                                name.trim().toLowerCase(),
                            ) ?? null;
                          if (!highlight) {
                            highlight = await api.createHighlight(name.trim());
                          }
                          await api.addStoryToHighlight(highlight.id, item.id);
                          showToast("Added to highlight");
                        })().catch(() => showToast("Could not add highlight"));
                      }}
                    >
                      Highlight
                    </button>
                    <button
                      type="button"
                      className="text-sm text-white/80 hover:text-white"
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
                      className="h-10 min-w-0 flex-1 rounded-full border border-white/35 bg-transparent px-4 text-sm text-white placeholder:text-white/50 outline-none focus:border-white"
                      onFocus={() => setReplyFocused(true)}
                      onBlur={() => setReplyFocused(false)}
                      onChange={(e) => setReply(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    {reply.trim() ? (
                      <button
                        type="submit"
                        disabled={replyBusy}
                        className="shrink-0 text-sm font-semibold text-white disabled:opacity-50"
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
                      "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90",
                      item.likedByViewer ? "text-[#ff3040]" : "text-white",
                    ].join(" ")}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleLike();
                    }}
                  >
                    <HeartIcon filled={Boolean(item.likedByViewer)} size={26} />
                  </button>
                  <button
                    type="button"
                    aria-label="Send story"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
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
        </div>

        {toast ? (
          <div className="pointer-events-none absolute bottom-8 left-1/2 z-20 -translate-x-1/2 rounded-full bg-white/95 px-4 py-2 text-sm font-medium text-black shadow-lg">
            {toast}
          </div>
        ) : null}
      </div>

      {sheet === "more" ? (
        <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <button
            type="button"
            className="absolute inset-0"
            aria-label="Close menu"
            onClick={() => setSheet(null)}
          />
          <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl bg-[var(--z-surface)] text-[var(--z-text)] shadow-xl">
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
    </Portal>
  );
}

function SendIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2L15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}
