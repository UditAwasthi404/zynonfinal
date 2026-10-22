"use client";

import { INTERESTS } from "@/lib/interests";

/** Chip grid for picking interests (min 3 suggested, no hard cap). */
export function InterestsPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const set = new Set(value);
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Interests">
      {INTERESTS.map((i) => {
        const on = set.has(i.id);
        return (
          <button
            key={i.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== i.id) : [...value, i.id])}
            className={[
              "z-press inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-semibold transition-colors",
              on
                ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                : "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
          >
            <span aria-hidden>{i.emoji}</span>
            {i.label}
          </button>
        );
      })}
    </div>
  );
}
