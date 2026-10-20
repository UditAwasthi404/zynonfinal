"use client";

import { useT } from "@/lib/i18n";
import { motion } from "framer-motion";
import type { FeedMode } from "@/lib/types";

const MODES: { id: FeedMode; label: string }[] = [
  { id: "FOLLOWING", label: "Following" },
  { id: "FAVORITES", label: "Favorites" },
  { id: "LATEST", label: "Latest" },
  { id: "SUGGESTED", label: "For you" },
];

export function HomeFeedModes({
  mode,
  onChange,
}: {
  mode: FeedMode;
  onChange: (mode: FeedMode) => void;
}) {
  const t = useT();
  return (
    <section className="z-enter" aria-label={t("Feed mode")}>
      <div className="grid grid-cols-4 gap-1 rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)]/80 p-1 backdrop-blur-md">
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange(m.id)}
              aria-pressed={active}
              className={[
                "relative flex h-8 items-center justify-center rounded-full px-3 text-[12px] font-semibold tracking-[-0.01em] transition-colors",
                active
                  ? "text-white"
                  : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
              ].join(" ")}
            >
              {active ? (
                <motion.span
                  layoutId="z-home-feed-mode-pill"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  className="pointer-events-none absolute inset-0 rounded-full bg-[image:var(--z-grad-primary)] shadow-[0_4px_12px_-2px_rgba(215,25,33,0.45)]"
                />
              ) : null}
              <span className="relative z-10 truncate">{t(m.label)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
