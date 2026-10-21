"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useEscapeLayer } from "@/lib/escape-stack";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/media-url";
import { timeAgo } from "@/lib/time-ago";
import type { InstantItem } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { Portal } from "@/components/ui/portal";
import { CloseIcon, StarIcon } from "@/components/ui/icons";

/**
 * Tap-through viewer for friends' instants. Each one is marked seen as it
 * shows; `onClose` gets the ids that were seen so the tray can drop them.
 */
export function InstantsViewer({
  items,
  onClose,
}: {
  items: InstantItem[];
  onClose: (seenIds: string[]) => void;
}) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const current = items[index]!;
  const seenIds = items.slice(0, index + 1).map((i) => i.id);

  useEscapeLayer(true, () => onClose(seenIds));

  useEffect(() => {
    void api.viewInstant(current.id).catch(() => undefined);
  }, [current.id]);

  function next() {
    if (index + 1 < items.length) setIndex(index + 1);
    else onClose(seenIds);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        setIndex((i) => Math.min(i + 1, items.length - 1));
      } else if (e.key === "ArrowLeft") {
        setIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items.length]);

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Instants"
        className="fixed inset-0 z-[200] flex items-center justify-center bg-black"
      >
        <button
          type="button"
          onClick={next}
          aria-label={index + 1 < items.length ? "Next instant" : "Close"}
          className="relative h-full w-full max-w-[520px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={current.id}
            src={mediaUrl(current.imageUrl)}
            alt={`Instant from ${current.user.username}`}
            className="absolute inset-0 h-full w-full object-contain"
          />
          {current.caption ? (
            <p className="absolute inset-x-0 top-[45%] bg-black/55 px-4 py-2.5 text-center text-[17px] font-semibold text-white">
              {current.caption}
            </p>
          ) : null}
        </button>

        <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto w-full max-w-[520px] px-3 pt-3">
          <div className="flex gap-1">
            {items.map((i, n) => (
              <span
                key={i.id}
                className={[
                  "h-[3px] flex-1 rounded-full",
                  n <= index ? "bg-white" : "bg-white/30",
                ].join(" ")}
              />
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-2 text-white">
            <Avatar
              src={current.user.avatarUrl}
              name={current.user.username}
              size="sm"
              className="!h-8 !w-8"
            />
            <span className="text-sm font-bold">{current.user.username}</span>
            <span className="text-[13px] text-white/70">
              {timeAgo(current.createdAt, t)}
            </span>
            {current.audience === "CLOSE_FRIENDS" ? (
              <span
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-[#1fb141]"
                title="Close friends"
              >
                <StarIcon size={10} filled />
              </span>
            ) : null}
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => onClose(seenIds)}
              className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"
              aria-label="Close"
            >
              <CloseIcon size={22} />
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
