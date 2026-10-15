"use client";

import { useTheme, type ThemeMode } from "@/providers/theme-provider";

const options: { id: ThemeMode; label: string; hint: string }[] = [
  { id: "light", label: "Light", hint: "Default" },
  { id: "dark", label: "Dark", hint: "Low light" },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="grid grid-cols-2 gap-2">
      {options.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            className={[
              "rounded-[var(--z-radius-sm)] border px-3 py-3 text-left transition-colors",
              active
                ? "border-[var(--z-accent)] bg-[var(--z-accent-soft)]"
                : "border-[var(--z-border)] bg-[var(--z-surface)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
          >
            <p className="text-sm font-medium">{opt.label}</p>
            <p className="mt-0.5 text-xs text-[var(--z-muted)]">{opt.hint}</p>
          </button>
        );
      })}
    </div>
  );
}
