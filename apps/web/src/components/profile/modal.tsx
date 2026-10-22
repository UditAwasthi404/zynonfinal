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
          className="z-fade absolute inset-0 bg-black/40 backdrop-blur-[6px]"
          aria-label="Close"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={[
            "z-enter relative z-10 flex w-full flex-col overflow-hidden rounded-t-[28px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow-lift)] sm:rounded-[28px]",
            "h-[min(94dvh,820px)] max-h-[min(94dvh,820px)]",
            maxW,
          ].join(" ")}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--z-border)] px-5 sm:px-6">
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--z-text)]">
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
