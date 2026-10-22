"use client";

import { useTheme, type ThemeMode } from "@/providers/theme-provider";

const options: { id: ThemeMode; label: string; hint: string }[] = [
  { id: "system", label: "System", hint: "Match your device" },
  { id: "light", label: "Light", hint: "Warm white, soft surfaces" },
  { id: "dark", label: "Dark", hint: "Deep charcoal, easy on the eyes" },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div
      className="grid grid-cols-1 gap-2 sm:grid-cols-3"
      role="radiogroup"
      aria-label="Theme"
    >
      {options.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(opt.id)}
            className={[
              "rounded-[var(--z-radius)] border px-3.5 py-3.5 text-left transition-colors",
              active
                ? "border-[var(--z-accent)] bg-[var(--z-accent-soft)] ring-1 ring-[var(--z-accent)]/30"
                : "border-[var(--z-border)] bg-[var(--z-bg)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
          >
            <p className="text-sm font-semibold">{opt.label}</p>
            <p className="mt-0.5 text-xs leading-snug text-[var(--z-muted)]">
              {opt.hint}
            </p>
          </button>
        );
      })}
    </div>
  );
}
