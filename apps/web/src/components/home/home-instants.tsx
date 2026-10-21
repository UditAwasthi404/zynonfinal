"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/media-url";
import type { InstantItem } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { CaptureStudio } from "@/components/capture/capture-studio";
import { InstantsViewer } from "@/components/instants/instants-viewer";
import { BoltIcon, CameraIcon } from "@/components/ui/icons";

const STACK_TILT = ["-8deg", "4deg", "-2deg"];

/** Home card: one click to capture, plus friends' unseen instants. */
export function HomeInstants() {
  const { user } = useAuth();
  const [feed, setFeed] = useState<InstantItem[]>([]);
  const [mine, setMine] = useState<InstantItem[]>([]);
  const [viewing, setViewing] = useState(false);
  const [capturing, setCapturing] = useState(false);

  const load = useCallback(() => {
    void api.instantsFeed().then(setFeed).catch(() => undefined);
    void api.myInstants().then(setMine).catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!user) return null;

  const authors = [...new Set(feed.map((i) => i.user.username))];
  const myViews = mine.reduce((sum, i) => sum + (i.viewsCount ?? 0), 0);
  const stack = feed.slice(-3);

  return (
    <section
      className="relative rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),var(--z-shadow-soft)] z-enter"
      aria-label="Instants"
    >
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-2 text-[13px] font-semibold tracking-[-0.01em] text-[var(--z-text)]">
          Instants
          {feed.length > 0 ? (
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--z-accent)]" />
          ) : null}
        </p>
        {mine.length > 0 ? (
          <p className="text-[12px] text-[var(--z-muted)]">
            {mine.length === 1 ? "Your instant" : `${mine.length} instants`} ·
            seen by {myViews}
          </p>
        ) : null}
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setCapturing(true)}
          className="flex w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-[14px] bg-[var(--z-surface-soft)] py-3 transition-colors hover:bg-[var(--z-hover)] one-press"
          aria-label="Capture an instant"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[image:var(--z-grad-primary)] text-white">
            <CameraIcon size={20} />
          </span>
          <span className="text-[11px] font-semibold text-[var(--z-text)]">
            Capture
          </span>
        </button>

        <button
          type="button"
          disabled={feed.length === 0}
          onClick={() => setViewing(true)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-[14px] border border-[var(--z-border)] px-3 text-left transition-colors enabled:hover:bg-[var(--z-hover)]"
          aria-label={
            feed.length > 0 ? `View ${feed.length} new instants` : "No new instants"
          }
        >
          {stack.length > 0 ? (
            <span className="relative h-[66px] w-[64px] shrink-0">
              {stack.map((i, n) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i.id}
                  src={mediaUrl(i.imageUrl)}
                  alt=""
                  className="absolute top-1 h-[58px] w-[42px] rounded-[8px] border-2 border-[var(--z-surface)] object-cover blur-[6px]"
                  style={{ left: n * 10, transform: `rotate(${STACK_TILT[n]})` }}
                />
              ))}
            </span>
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--z-surface-soft)] text-[var(--z-muted)]">
              <BoltIcon size={18} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-[var(--z-text)]">
              {feed.length > 0
                ? `${feed.length} new instant${feed.length === 1 ? "" : "s"}`
                : "No new instants"}
            </span>
            <span className="mt-0.5 line-clamp-2 text-[12px] text-[var(--z-muted)]">
              {feed.length > 0
                ? `From ${authors.slice(0, 2).join(", ")}${
                    authors.length > 2 ? ` +${authors.length - 2}` : ""
                  }`
                : "Snap a quick photo for your followers or close friends."}
            </span>
          </span>
        </button>
      </div>

      <CaptureStudio
        open={capturing}
        mode="instant"
        onClose={() => setCapturing(false)}
        onDone={load}
      />
      {viewing && feed.length > 0 ? (
        <InstantsViewer
          items={feed}
          onClose={(seenIds) => {
            setViewing(false);
            const seen = new Set(seenIds);
            setFeed((prev) => prev.filter((i) => !seen.has(i.id)));
          }}
        />
      ) : null}
    </section>
  );
}
