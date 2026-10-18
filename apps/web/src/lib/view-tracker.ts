"use client";

import { api } from "./api";

/**
 * Cheap feed-impression tracking for creator insights.
 * A post counts once it is ≥60% on screen for 1s; ids are batched and sent
 * every few seconds (the server dedupes per viewer/post/day).
 */
const pending = new Set<string>();
const sentToday = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function flush() {
  timer = null;
  if (!pending.size) return;
  const ids = [...pending].slice(0, 30);
  ids.forEach((id) => pending.delete(id));
  void api.recordViews(ids).catch(() => undefined);
  if (pending.size) schedule();
}

function schedule() {
  if (timer) return;
  timer = setTimeout(flush, 4000);
}

export function queueView(postId: string) {
  if (sentToday.has(postId)) return;
  sentToday.add(postId);
  pending.add(postId);
  if (!listening && typeof document !== "undefined") {
    listening = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  }
  schedule();
}

/** Observe an element and queue a view after it has been mostly visible for 1s. */
export function observeView(el: Element, postId: string): () => void {
  if (typeof IntersectionObserver === "undefined") return () => undefined;
  let dwell: ReturnType<typeof setTimeout> | null = null;
  const io = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) {
        if (!dwell) dwell = setTimeout(() => queueView(postId), 1000);
      } else if (dwell) {
        clearTimeout(dwell);
        dwell = null;
      }
    },
    { threshold: 0.6 },
  );
  io.observe(el);
  return () => {
    if (dwell) clearTimeout(dwell);
    io.disconnect();
  };
}
