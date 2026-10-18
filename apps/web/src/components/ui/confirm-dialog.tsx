"use client";

import { useEffect, useId, useRef } from "react";
import { Portal } from "@/components/ui/portal";
import { Button } from "@/components/ui/button";

type Tone = "default" | "warning" | "danger";

type Props = {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * In-app confirm sheet — replaces window.confirm for discard / destructive asks.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  busy,
  onConfirm,
  onCancel,
}: Props) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => cancelRef.current?.focus(), 30);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (!busy) onCancel();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  const confirmVariant =
    tone === "danger" ? "danger" : tone === "warning" ? "primary" : "primary";

  return (
    <Portal>
      <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
        <button
          type="button"
          className="absolute inset-0 bg-black/45"
          aria-label="Dismiss"
          disabled={busy}
          onClick={onCancel}
        />
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          className="relative z-10 w-full max-w-[400px] overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)]"
        >
          <div
            className={[
              "mb-3 flex h-10 w-10 items-center justify-center rounded-full text-[18px]",
              tone === "danger"
                ? "bg-[var(--z-danger-soft)] text-[var(--z-danger)]"
                : tone === "warning"
                  ? "bg-[color-mix(in_srgb,var(--z-warning)_18%,transparent)] text-[var(--z-warning)]"
                  : "bg-[var(--z-accent-soft)] text-[var(--z-accent)]",
            ].join(" ")}
            aria-hidden
          >
            {tone === "danger" ? "!" : "?"}
          </div>
          <h2 id={titleId} className="text-[17px] font-bold tracking-[-0.02em]">
            {title}
          </h2>
          {description ? (
            <p
              id={descId}
              className="mt-1.5 text-[13px] leading-relaxed text-[var(--z-muted)]"
            >
              {description}
            </p>
          ) : null}
          <div className="mt-5 flex justify-end gap-2">
            <Button
              ref={cancelRef}
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={onCancel}
            >
              {cancelLabel}
            </Button>
            <Button
              type="button"
              variant={confirmVariant}
              disabled={busy}
              onClick={onConfirm}
            >
              {busy ? "Working…" : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
