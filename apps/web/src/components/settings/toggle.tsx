"use client";

import { motion } from "framer-motion";

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        "relative h-7 w-12 shrink-0 rounded-full p-0.5 transition-all duration-200 disabled:opacity-50",
        checked
          ? "bg-[image:var(--z-grad-primary)] shadow-[0_4px_12px_-2px_rgba(215,25,33,0.45)]"
          : "border border-[var(--z-border)] bg-[var(--z-surface-high)]",
      ].join(" ")}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 520, damping: 32 }}
        className={[
          "block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.22)]",
          checked ? "ml-auto" : "ml-0",
        ].join(" ")}
      />
    </button>
  );
}
