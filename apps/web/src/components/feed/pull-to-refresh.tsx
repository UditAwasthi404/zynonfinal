"use client";

import { useEffect, useRef, useState } from "react";
import { Spinner } from "@/components/ui/spinner";

const THRESHOLD = 72;
const MAX_PULL = 110;

/**
 * Touch-only pull-to-refresh for phone web. It only engages when the page is
 * scrolled to the very top, so normal scrolling and desktop are untouched.
 */
export function PullToRefresh({
  onRefresh,
  disabled,
}: {
  onRefresh: () => Promise<unknown>;
  disabled?: boolean;
}) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  const refreshRef = useRef(onRefresh);

  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (disabled || busy) return;
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    const set = (v: number) => {
      pullRef.current = v;
      setPull(v);
    };
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      // Ignore pulls that start inside a modal / sheet / horizontal scroller.
      const t = e.target as HTMLElement | null;
      if (t?.closest('[role="dialog"], [role="list"], input, textarea')) return;
      start.current = e.touches[0]!.clientY;
      setDragging(true);
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0]!.clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        if (pullRef.current) set(0);
        return;
      }
      // Rubber-band: resistance grows with distance.
      set(Math.min(MAX_PULL, dy * 0.5));
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      setDragging(false);
      if (pullRef.current >= THRESHOLD) {
        setBusy(true);
        set(THRESHOLD * 0.75);
        void refreshRef
          .current()
          .catch(() => undefined)
          .finally(() => {
            setBusy(false);
            set(0);
          });
      } else {
        set(0);
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [disabled, busy]);

  const progress = Math.min(1, pull / THRESHOLD);
  if (pull === 0 && !busy) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none flex justify-center overflow-hidden lg:hidden"
      style={{
        height: pull,
        transition: dragging ? "none" : "height 220ms var(--z-ease-standard)",
      }}
    >
      <div
        className="mt-3 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] shadow-sm"
        style={{ opacity: progress, transform: `scale(${0.6 + progress * 0.4})` }}
      >
        {busy ? (
          <>
            <Spinner size="sm" />
            <span className="sr-only">Refreshing feed</span>
          </>
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.4}
            aria-hidden
            style={{ transform: `rotate(${progress >= 1 ? 180 : progress * 150}deg)` }}
          >
            <path d="M12 5v14M6 13l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
    </div>
  );
}
