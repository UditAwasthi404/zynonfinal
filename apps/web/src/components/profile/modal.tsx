"use client";

import { useEffect, type ReactNode } from "react";
import { Portal } from "@/components/ui/portal";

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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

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
          className="absolute inset-0 bg-[rgba(32,33,36,0.55)] z-fade backdrop-blur-[2px]"
          aria-label="Close"
          onClick={onClose}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={[
            "relative z-10 flex w-full flex-col overflow-hidden rounded-t-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] z-enter sm:rounded-[var(--z-radius)]",
            // Hard height cap so content never pushes the page off-screen
            "h-[min(94dvh,820px)] max-h-[min(94dvh,820px)]",
            maxW,
          ].join(" ")}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--z-border)] px-4 sm:px-5">
            <h2 className="font-display text-base font-semibold tracking-[-0.02em]">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="z-icon-btn !h-9 !w-9 text-xl leading-none"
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
