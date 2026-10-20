"use client";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useT } from "@/lib/i18n";

export type CreateTarget = "post" | "story" | "reel";

export function CreateChooser({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (target: CreateTarget) => void;
}) {
  const t = useT();
  const options: {
    id: CreateTarget;
    label: string;
    hint: string;
  }[] = [
    { id: "post", label: t("Post"), hint: t("Share to your feed") },
    { id: "story", label: t("Story"), hint: t("Disappears after a day") },
    { id: "reel", label: t("Reel"), hint: t("Vertical clip for Reels") },
  ];

  return (
    <BottomSheet open={open} onClose={onClose} label={t("Create")}>
      <div className="px-1 pb-2 pt-1">
        <p className="z-glyph mb-3 px-3">{t("What are you creating?")}</p>
        <div className="flex flex-col gap-1.5">
          {options.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => onPick(o.id)}
              className="flex items-center gap-3 rounded-[12px] border border-[var(--z-border)] px-3.5 py-3 text-left transition-colors hover:border-[var(--z-border-strong)] hover:bg-[var(--z-hover)]"
            >
              <ChooserGlyph id={o.id} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold tracking-[-0.01em]">
                  {o.label}
                </span>
                <span className="block text-[12px] text-[var(--z-muted)]">
                  {o.hint}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}

function ChooserGlyph({ id }: { id: CreateTarget }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 22,
    height: 22,
    className: "shrink-0 text-[var(--z-text)]",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 1.8,
    "aria-hidden": true as const,
  };
  if (id === "story") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.5" strokeDasharray="3 2.5" />
        <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "reel") {
    return (
      <svg {...common}>
        <rect x="5" y="3" width="14" height="18" rx="2.5" />
        <path d="M10 9.5v5l4.5-2.5-4.5-2.5z" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path strokeLinecap="round" d="M12 8v8M8 12h8" />
    </svg>
  );
}
