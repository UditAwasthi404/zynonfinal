"use client";

import { useEffect, type ReactNode } from "react";
import { Portal } from "@/components/ui/portal";
import { useEscapeLayer } from "@/lib/escape-stack";

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
  size = "md",
  bodyClassName,
  /** Stack above story viewer (z-190) and other overlays when needed */
  layer = "default",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** @deprecated prefer size="lg" */
  wide?: boolean;
  size?: "md" | "lg" | "xl";
  /** Override scrollable body styles (e.g. flush layouts) */
  bodyClassName?: string;
  layer?: "default" | "story";
}) {
  useEscapeLayer(open, onClose);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const maxW =
    size === "xl" || wide
      ? "sm:max-w-5xl"
      : size === "lg"
        ? "sm:max-w-xl"
        : "sm:max-w-md";

  const zClass = layer === "story" ? "z-[220]" : "z-[180]";

  return (
    <Portal>
      <div
        className={`fixed inset-0 ${zClass} flex items-end justify-center p-0 sm:items-center sm:p-4`}
      >
        <button
          type="button"
          className="z-fade absolute inset-0 bg-black/55 backdrop-blur-[4px]"
          aria-label="Close"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={[
            "z-enter relative z-10 flex w-full flex-col overflow-hidden rounded-t-[var(--z-radius-lg)] border border-[var(--z-border-strong)] bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),var(--z-shadow)] sm:rounded-[var(--z-radius-lg)]",
            "h-[min(94dvh,820px)] max-h-[min(94dvh,820px)]",
            maxW,
          ].join(" ")}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-[image:var(--z-grad-primary)] opacity-85"
          />
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--z-border)] bg-[color-mix(in_srgb,var(--z-surface)_80%,transparent)] px-4 sm:px-5">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em] text-[var(--z-text)]">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="z-icon-btn !h-8 !w-8 border border-transparent text-lg leading-none hover:border-[var(--z-border)]"
              aria-label="Close dialog"
            >
              ×
            </button>
          </div>
          <div
            className={
              bodyClassName ?? "min-h-0 flex-1 overflow-y-auto"
            }
          >
            {children}
          </div>
        </div>
      </div>
    </Portal>
  );
}
