"use client";

import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";

function typingTarget(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

const FOCUS_ATTR = "data-kbd-focus";

function posts() {
  return Array.from(document.querySelectorAll<HTMLElement>("article.z-moment"));
}

function current(list: HTMLElement[]) {
  const marked = list.findIndex((el) => el.hasAttribute(FOCUS_ATTR));
  if (marked >= 0) return marked;
  // nearest to the top of the viewport
  let best = -1;
  let bestD = Infinity;
  list.forEach((el, i) => {
    const d = Math.abs(el.getBoundingClientRect().top - 80);
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

function focusPost(el: HTMLElement) {
  posts().forEach((p) => p.removeAttribute(FOCUS_ATTR));
  el.setAttribute(FOCUS_ATTR, "");
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Global keyboard shortcuts:
 *  ⌘/Ctrl+K palette · J/K next/previous post · L like · C comment ·
 *  S save · ? shortcut help · G then H/M/N/E go home/messages/notifications/explore
 */
export function useGlobalShortcuts({
  onPalette,
  onNavigate,
}: {
  onPalette: () => void;
  onNavigate: (href: string) => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    let gPending = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onPalette();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typingTarget(e.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const key = e.key;
      if (gPending && Date.now() - gPending < 900) {
        const map: Record<string, string> = { h: "/", m: "/messages", n: "/notifications", e: "/explore", p: "/prompt" };
        gPending = 0;
        if (map[key]) { e.preventDefault(); onNavigate(map[key]); }
        return;
      }
      if (key === "g") { gPending = Date.now(); return; }
      if (key === "?") { e.preventDefault(); setHelpOpen(true); return; }
      const list = posts();
      if (!list.length) return;
      const i = current(list);
      if (key === "j" || key === "k") {
        e.preventDefault();
        const next = list[Math.max(0, Math.min(list.length - 1, i + (key === "j" ? 1 : -1)))];
        if (next) focusPost(next);
        return;
      }
      const actions: Record<string, string> = { l: "like", c: "comment", s: "save" };
      if (actions[key] && i >= 0) {
        const btn = list[i].querySelector<HTMLButtonElement>(`[data-action="${actions[key]}"]`);
        if (btn) { e.preventDefault(); btn.click(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPalette, onNavigate]);

  return { helpOpen, setHelpOpen };
}

const ROWS: [string, string][] = [
  ["⌘ K / Ctrl K", "Open command palette"],
  ["J / K", "Next / previous post"],
  ["L", "Like focused post"],
  ["C", "Comment on focused post"],
  ["S", "Save focused post"],
  ["G then H", "Go home"],
  ["G then M", "Go to messages"],
  ["G then N", "Go to notifications"],
  ["G then E", "Go to explore"],
  ["G then P", "Go to daily prompt"],
  ["?", "Show this help"],
  ["Esc", "Close dialogs"],
];

const GESTURES: [string, string][] = [
  ["Right-click / long-press", "More options on posts, comments, chats, stories, notifications and profiles"],
  ["Swipe a message right", "Reply to it"],
  ["React 1️⃣ 2️⃣ … on a poll", "Vote (or tap the option)"],
];

export function ShortcutsHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <BottomSheet open={open} onClose={onClose} label="Keyboard shortcuts">
      <h2 className="px-4 pb-2 pt-1 text-[17px] font-semibold">Keyboard shortcuts</h2>
      <dl className="grid gap-1 px-1 pb-2">
        {ROWS.map(([k, d]) => (
          <div key={k} className="flex items-center justify-between gap-4 rounded-[14px] px-3 py-2.5 hover:bg-[var(--z-hover)]">
            <dt className="text-[14px]">{d}</dt>
            <dd>
              <kbd className="rounded-[8px] border border-[var(--z-border-strong)] bg-[var(--z-surface-soft)] px-2 py-1 font-mono text-[12px]">{k}</kbd>
            </dd>
          </div>
        ))}
      </dl>
      <h3 className="px-5 pb-1.5 pt-3 text-[13px] font-semibold text-[var(--z-muted)]">Gestures</h3>
      <dl className="grid gap-1 px-1 pb-3">
        {GESTURES.map(([k, d]) => (
          <div key={k} className="rounded-[14px] px-3 py-2.5">
            <dt className="text-[14px] font-semibold">{k}</dt>
            <dd className="mt-0.5 text-[13px] text-[var(--z-muted)]">{d}</dd>
          </div>
        ))}
      </dl>
    </BottomSheet>
  );
}
