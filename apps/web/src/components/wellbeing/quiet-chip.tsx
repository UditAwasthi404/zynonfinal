"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { QuietState } from "@/lib/types";
import { MoonIcon } from "@/components/ui/icons";

/** Small "Quiet mode on" pill linking to time management. */
export function QuietChip() {
  const [q, setQ] = useState<QuietState | null>(null);
  useEffect(() => {
    let alive = true;
    api
      .getSettings()
      .then((s) => {
        if (alive) setQ(s.quiet ?? null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!q?.active) return null;
  const until = q.until
    ? new Date(q.until).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })
    : null;
  return (
    <Link
      href="/settings/time-management"
      className="z-quiet-chip mb-3 flex items-center gap-2 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-2 text-[13px] font-medium"
    >
      <MoonIcon size={16} aria-hidden className="shrink-0" />
      <span className="flex-1">
        Quiet mode is on{until ? ` until ${until}` : ""} — push notifications are paused
      </span>
      <span className="text-[var(--z-muted)]">Edit</span>
    </Link>
  );
}
