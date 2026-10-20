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
          className="z-sheet-up relative z-10 max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-t-[var(--z-radius-lg)] border border-[var(--z-border-strong)] bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] pb-[env(safe-area-inset-bottom,0px)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),var(--z-shadow)] sm:rounded-[var(--z-radius-lg)]"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-[image:var(--z-grad-primary)] opacity-80"
          />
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
    <p className="px-4 pb-1 pt-3 font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--z-muted)]">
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
        "block w-full border-b border-[var(--z-border)]/50 px-4 py-3.5 text-center text-[14px] font-semibold transition-colors last:border-b-0 disabled:opacity-50",
        danger
          ? "text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
          : "text-[var(--z-text)] hover:bg-[var(--z-hover)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
