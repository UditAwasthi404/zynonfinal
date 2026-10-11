"use client";

import { useEffect, type ReactNode } from "react";

export function Modal({
  open,
  title,
  onClose,
  children,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/55"
        aria-label="Close"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={[
          "relative z-10 max-h-[min(90dvh,720px)] w-full overflow-hidden rounded-xl border border-[var(--ig-border)] bg-white shadow-xl",
          wide ? "max-w-lg" : "max-w-md",
        ].join(" ")}
      >
        <div className="flex items-center justify-between border-b border-[var(--ig-border)] px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xl leading-none text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)]"
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        <div className="max-h-[calc(min(90dvh,720px)-52px)] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}
