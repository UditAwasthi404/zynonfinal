"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Portal } from "./portal";

/**
 * Instagram-style action sheet: slides up from the bottom on phones, centred
 * card on larger screens. Escape / backdrop close, body scroll lock, focus
 * moves into the sheet and returns to the trigger on close.
 */
export function BottomSheet({
  open,
  onClose,
  label,
  children,
  role = "dialog",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  role?: "dialog" | "menu";
}) {
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panel.current?.querySelector<HTMLElement>(
      "button:not([disabled]), a[href], input, textarea",
    );
    first?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return (
    <Portal>
      <div className="fixed inset-0 z-[240] flex items-end justify-center sm:items-center sm:p-4">
        <button
          type="button"
          className="z-fade-in absolute inset-0 bg-black/50"
          aria-label="Close"
          tabIndex={-1}
          onClick={onClose}
        />
        <div
          ref={panel}
          role={role}
          aria-modal="true"
          aria-label={label}
          className="z-sheet-up relative z-10 max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-[var(--z-radius-lg)] border border-[var(--z-border)] bg-[var(--z-surface)] pb-[env(safe-area-inset-bottom,0px)] shadow-[var(--z-shadow)] sm:rounded-[var(--z-radius)]"
        >
          <div className="flex justify-center pt-3 sm:hidden" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-[var(--z-border)]" />
          </div>
          {children}
        </div>
      </div>
    </Portal>
  );
}

export function SheetSection({ children }: { children: ReactNode }) {
  return (
    <p className="px-4 pb-1 pt-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
      {children}
    </p>
  );
}

export function SheetItem({
  children,
  onClick,
  danger,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={[
        "block w-full px-4 py-3.5 text-center text-[15px] font-semibold transition-colors disabled:opacity-50",
        danger
          ? "text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
          : "text-[var(--z-text)] hover:bg-[var(--z-hover)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
