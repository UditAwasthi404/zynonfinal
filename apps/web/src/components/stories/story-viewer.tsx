"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { StoryItem, StoryTrayGroup } from "@/lib/types";
import { LikersModal } from "@/components/feed/likers-modal";
import { HeartIcon } from "@/components/feed/post-icons";
import { MediaFrame } from "@/components/media/media-frame";
import { Portal } from "@/components/ui/portal";

export function StoryViewer({
  groups,
  startGroupIndex,
  onClose,
}: {
  groups: StoryTrayGroup[];
  startGroupIndex: number;
  onClose: () => void;
}) {
  const [groupIdx, setGroupIdx] = useState(startGroupIndex);
  const [itemIdx, setItemIdx] = useState(0);
  const [localItems, setLocalItems] = useState<Record<string, StoryItem>>({});
  const [sheet, setSheet] = useState<"viewers" | "likes" | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const group = groups[groupIdx];
  const baseItem = group?.items[itemIdx];
  const item = baseItem
    ? (localItems[baseItem.id] ?? baseItem)
    : undefined;
  const isVideo = item?.mediaType === "VIDEO";
  const paused = sheet !== null;

  const patchItem = useCallback((id: string, patch: Partial<StoryItem>) => {
    setLocalItems((prev) => {
      const cur =
        prev[id] ??
        groups.flatMap((g) => g.items).find((s) => s.id === id);
      if (!cur) return prev;
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  }, [groups]);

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
    if (!item || paused) return;
    void api.viewStory(item.id).catch(() => undefined);
  }, [item?.id, paused]);

  useEffect(() => {
    if (!item || isVideo || paused) return;
    const t = window.setTimeout(() => goNext(), 5000);
    return () => window.clearTimeout(t);
  }, [item?.id, isVideo, goNext, paused]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (sheet) {
          setSheet(null);
          return;
        }
        onCloseRef.current();
      }
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [goNext, goPrev, sheet]);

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
        <div className="relative z-10 flex h-[min(90dvh,720px)] w-full max-w-md flex-col">
          <div className="mb-2 flex gap-1">
            {group.items.map((s, i) => (
              <div
                key={s.id}
                className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  className={[
                    "h-full bg-white transition-all",
                    i < itemIdx ? "w-full" : i === itemIdx ? "w-full" : "w-0",
                  ].join(" ")}
                />
              </div>
            ))}
          </div>
          <div className="mb-2 flex items-center justify-between text-sm text-white">
            <p className="font-medium">@{group.user.username}</p>
            <button type="button" onClick={onClose} className="px-2 text-lg">
              ×
            </button>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-[var(--z-radius)] bg-black">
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
              className="h-full w-full object-contain"
              onEnded={isVideo && !paused ? goNext : undefined}
            />
            <button
              type="button"
              className="absolute inset-y-0 left-0 w-1/3"
              aria-label="Previous"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 w-1/3"
              aria-label="Next"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
            />
            {item.caption ? (
              <p className="absolute inset-x-0 bottom-14 bg-gradient-to-t from-black/70 to-transparent px-4 pb-2 pt-8 text-sm text-white">
                {item.caption}
              </p>
            ) : null}

            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-10">
              {item.isOwn ? (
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
              ) : (
                <button
                  type="button"
                  aria-label={item.likedByViewer ? "Unlike" : "Like"}
                  disabled={likeBusy}
                  className={[
                    "inline-flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90",
                    item.likedByViewer ? "text-[#ff3040]" : "text-white",
                  ].join(" ")}
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleLike();
                  }}
                >
                  <HeartIcon filled={Boolean(item.likedByViewer)} size={28} />
                </button>
              )}
              {item.isOwn ? (
                <button
                  type="button"
                  className="text-sm text-white/80 hover:text-white"
                  onClick={(e) => {
                    e.stopPropagation();
                    void api.deleteStory(item.id).then(onClose);
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <LikersModal
        open={sheet === "viewers"}
        title="Views"
        sourceKey={`viewers:${item.id}`}
        onClose={() => setSheet(null)}
        load={() => api.storyViewers(item.id)}
      />
      <LikersModal
        open={sheet === "likes"}
        title="Likes"
        sourceKey={`likes:${item.id}`}
        onClose={() => setSheet(null)}
        load={() => api.storyLikers(item.id)}
      />
    </Portal>
  );
}
