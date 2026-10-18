"use client";

import { useT } from "@/lib/i18n";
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
      <div className="flex gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChange(m.id)}
              aria-pressed={active}
              className={[
                "shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                active
                  ? "bg-[var(--z-surface-soft)] text-[var(--z-text)]"
                  : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
              ].join(" ")}
            >
              {t(m.label)}
            </button>
          );
        })}
      </div>
    </section>
  );
}
