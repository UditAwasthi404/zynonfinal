"use client";

import { useT } from "@/lib/i18n";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Portal } from "@/components/ui/portal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export type WizardStep = {
  id: string;
  label: string;
};

type Props = {
  open: boolean;
  title: string;
  steps: WizardStep[];
  stepIndex: number;
  dirty?: boolean;
  onClose: () => void;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  busy?: boolean;
  /** Wider panel for split caption / edit layouts */
  wide?: boolean;
  children: ReactNode;
  footerExtra?: ReactNode;
  headerAction?: ReactNode;
};

/**
 * Multi-step creation modal: progress rail, focus trap, in-app discard confirm.
 */
export function CreateWizardShell({
  open,
  title,
  steps,
  stepIndex,
  dirty,
  onClose,
  onBack,
  onNext,
  nextLabel = "Next",
  nextDisabled,
  busy,
  wide,
  children,
  footerExtra,
  headerAction,
}: Props) {
  const titleId = useId();
  const t = useT();
  const panelRef = useRef<HTMLDivElement>(null);
  const firstFocus = useRef<HTMLButtonElement>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  function requestClose() {
    if (busy) return;
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    onClose();
  }

  useEffect(() => {
    if (!open) {
      setDiscardOpen(false);
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => firstFocus.current?.focus(), 40);

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (discardOpen) return;
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusables.length) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirty, busy, discardOpen]);

  if (!open) return null;

  const step = steps[stepIndex];

  return (
    <Portal>
      <div className="fixed inset-0 z-[180] flex items-end justify-center p-0 sm:items-center sm:p-4">
        <button
          type="button"
          className="absolute inset-0 bg-black/55 z-fade"
          aria-label="Dismiss"
          onClick={requestClose}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className={[
            "relative z-10 flex h-[min(94dvh,860px)] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] z-enter sm:rounded-2xl",
            wide ? "max-w-5xl" : "max-w-3xl",
          ].join(" ")}
        >
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[var(--z-border)] px-4">
            <button
              ref={firstFocus}
              type="button"
              onClick={requestClose}
              className="z-icon-btn !h-9 !w-9 text-lg"
              aria-label="Close"
            >
              ×
            </button>
            <div className="min-w-0 flex-1">
              <h2
                id={titleId}
                className="truncate text-[15px] font-bold tracking-[-0.02em]"
              >
                {title}
              </h2>
              <p className="text-[11px] text-[var(--z-muted)]">
                {t("Step {n} of {total}", { n: stepIndex + 1, total: steps.length })}
                {step ? ` · ${step.label}` : ""}
              </p>
            </div>
            {headerAction}
          </header>

          <nav
            aria-label="Progress"
            className="flex shrink-0 gap-1.5 border-b border-[var(--z-border)] px-4 py-3"
          >
            {steps.map((s, i) => (
              <div key={s.id} className="flex min-w-0 flex-1 flex-col gap-1">
                <div
                  className="h-1 rounded-full transition-[background] duration-200"
                  style={
                    i <= stepIndex
                      ? { background: "var(--z-create-grad)" }
                      : { background: "var(--z-surface-soft)" }
                  }
                />
                <span
                  className={[
                    "truncate text-[10px] font-semibold uppercase tracking-[0.06em]",
                    i === stepIndex
                      ? "text-[var(--z-text)]"
                      : "text-[var(--z-muted)]",
                  ].join(" ")}
                >
                  {s.label}
                </span>
              </div>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

          <footer className="flex shrink-0 flex-col gap-2 border-t border-[var(--z-border)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">{footerExtra}</div>
            <div className="flex justify-end gap-2">
              {onBack && stepIndex > 0 ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={onBack}
                >
                  {t("Back")}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={requestClose}
                >
                  {t("Cancel")}
                </Button>
              )}
              {onNext ? (
                <Button
                  type="button"
                  disabled={nextDisabled || busy}
                  onClick={onNext}
                >
                  {busy ? "Working…" : nextLabel}
                </Button>
              ) : null}
            </div>
          </footer>
        </div>
      </div>

      <ConfirmDialog
        open={discardOpen}
        title={t("Discard this draft?")}
        description={t("Unsaved media, tags, and caption will be lost.")}
        confirmLabel={t("Discard")}
        cancelLabel={t("Keep editing")}
        tone="warning"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
      />
    </Portal>
  );
}
