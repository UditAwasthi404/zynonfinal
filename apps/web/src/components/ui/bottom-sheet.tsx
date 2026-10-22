"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Portal } from "./portal";
import { useEscapeLayer } from "@/lib/escape-stack";

/**
 * Action sheet: slides up from the bottom on phones, centred glassmorphic
 * card on larger screens with specular top highlight.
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

  useEscapeLayer(open, () => onCloseRef.current());

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = panel.current?.querySelector<HTMLElement>(
      "button:not([disabled]), a[href], input, textarea",
    );
    first?.focus({ preventScroll: true });
    return () => {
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
          className="z-fade-in absolute inset-0 bg-black/55 backdrop-blur-[4px]"
          aria-label="Close"
          tabIndex={-1}
          onClick={onClose}
        />
        <div
          ref={panel}
          role={role}
          aria-modal="true"
          aria-label={label}
          className="z-sheet-up relative z-10 max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-[var(--z-border)] bg-[var(--z-surface)] pb-[max(8px,env(safe-area-inset-bottom,0px))] shadow-[var(--z-shadow-lift)] sm:rounded-[28px]"
        >
          <div className="flex justify-center pt-3 sm:hidden" aria-hidden>
            <span className="h-1 w-10 rounded-full bg-[var(--z-border-strong)]" />
          </div>
          {children}
        </div>
      </div>
    </Portal>
  );
}

export function SheetSection({ children }: { children: ReactNode }) {
  return (
    <p className="px-5 pb-1.5 pt-4 text-[13px] font-semibold text-[var(--z-muted)]">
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
        "block w-full border-b border-[var(--z-border)]/50 px-5 py-4 text-center text-[15px] font-semibold transition-colors last:border-b-0 disabled:opacity-50",
        danger
          ? "text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
          : "text-[var(--z-text)] hover:bg-[var(--z-hover)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
