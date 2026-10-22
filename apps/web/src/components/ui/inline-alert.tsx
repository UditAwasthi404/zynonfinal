"use client";

import type { ReactNode } from "react";
import { CheckIcon, CloseIcon, WarningIcon } from "@/components/ui/icons";

type Tone = "error" | "warning" | "info" | "success";

const toneClass: Record<Tone, string> = {
  error:
    "border-[var(--z-danger)]/40 bg-[var(--z-danger-soft)] text-[var(--z-danger)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]",
  warning:
    "border-[color-mix(in_srgb,var(--z-warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--z-warning)_12%,transparent)] text-[var(--z-text)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]",
  info: "border-[var(--z-border-strong)] bg-[image:var(--z-grad-soft)] text-[var(--z-text)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1),var(--z-shadow-soft)]",
  success:
    "border-[color-mix(in_srgb,var(--z-success)_35%,transparent)] bg-[color-mix(in_srgb,var(--z-success)_10%,transparent)] text-[var(--z-success)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)]",
};

const icons: Record<Tone, ReactNode> = {
  error: <CloseIcon size={11} />,
  warning: <WarningIcon size={11} />,
  info: (
    <span className="text-[11px] font-bold leading-none text-[var(--z-accent-text)]" aria-hidden>
      i
    </span>
  ),
  success: <CheckIcon size={11} />,
};

type Props = {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  id?: string;
  onDismiss?: () => void;
  className?: string;
};

/** Inline error / warning / info banner — never use native prompts for these. */
export function InlineAlert({
  tone = "error",
  title,
  children,
  id,
  onDismiss,
  className = "",
}: Props) {
  return (
    <div
      id={id}
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={[
        "flex gap-3 rounded-xl border px-3.5 py-3 text-[13px] leading-snug",
        toneClass[tone],
        className,
      ].join(" ")}
    >
      <span
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current/20 bg-black/5 text-[11px] font-bold"
        aria-hidden
      >
        {icons[tone]}
      </span>
      <div className="min-w-0 flex-1">
        {title ? (
          <p className="font-bold tracking-[-0.01em]">{title}</p>
        ) : null}
        <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-md px-1.5 text-[16px] leading-none opacity-70 hover:opacity-100"
          aria-label="Dismiss"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
