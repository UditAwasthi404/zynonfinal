"use client";

import Link from "next/link";
import { todaysPrompt } from "@/lib/daily-prompt";

/** Compact home card linking to today's shared prompt. */
export function HomeDailyPrompt() {
  const p = todaysPrompt();
  return (
    <Link
      href="/prompt"
      className="z-press group flex items-center gap-4 rounded-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] p-4 shadow-[var(--z-shadow-soft)] transition hover:shadow-[var(--z-shadow-lift)]"
    >
      <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] text-[22px] text-white" style={{ background: "var(--z-create-grad)" }}>
        ✦
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--z-accent)]">Today’s prompt</span>
        <span className="mt-0.5 block truncate text-[15px] font-semibold">{p.text}</span>
      </span>
      <span aria-hidden className="text-[var(--z-muted)] transition group-hover:translate-x-0.5">→</span>
    </Link>
  );
}
