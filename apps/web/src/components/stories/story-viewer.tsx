"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { MediaFrame } from "@/components/media/media-frame";
import { Portal } from "@/components/ui/portal";
import type { StoryTrayGroup } from "@/lib/types";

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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const group = groups[groupIdx];
  const item = group?.items[itemIdx];
  const isVideo = item?.mediaType === "VIDEO";

  const goNext = useCallback(() => {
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
  }, [groups, groupIdx, itemIdx]);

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

  useEffect(() => {
    if (!item) return;
    void api.viewStory(item.id).catch(() => undefined);
  }, [item?.id]);

  useEffect(() => {
    if (!item || isVideo) return;
    const t = window.setTimeout(() => goNext(), 5000);
    return () => window.clearTimeout(t);
  }, [item?.id, isVideo, goNext]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [goNext, goPrev]);

  if (!group || !item) return null;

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
            autoPlay
            muted
            loop={false}
            controls={false}
            className="h-full w-full object-contain"
            onEnded={isVideo ? goNext : undefined}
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
            <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-4 pt-8 text-sm text-white">
              {item.caption}
            </p>
          ) : null}
        </div>
        {item.isOwn ? (
          <button
            type="button"
            className="mt-3 text-sm text-white/80 hover:text-white"
            onClick={() => {
              void api.deleteStory(item.id).then(onClose);
            }}
          >
            Delete story
          </button>
        ) : null}
      </div>
    </div>
    </Portal>
  );
}
