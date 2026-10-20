"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Portal } from "@/components/ui/portal";
import { Button } from "@/components/ui/button";
import { useEscapeLayer } from "@/lib/escape-stack";

type Tone = "default" | "warning" | "danger";

type Props = {
  open: boolean;
  title: string;
  description?: string;
  /** Optional contextual preview (e.g., message text, @username, or item summary) */
  contextPreview?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: Tone;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

function ToneGlyph({ tone }: { tone: Tone }) {
  if (tone === "danger") {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
        />
      </svg>
    );
  }
  if (tone === "warning") {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" d="M12 8v4.5M12 16h.01" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden
    >
      <circle cx="12" cy="12" r="9" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m8.5 12.5 2.3 2.3 4.7-4.8"
      />
    </svg>
  );
}

/**
 * In-app confirm sheet — replaces window.confirm for discard / destructive asks.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  contextPreview,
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
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !busy && document.activeElement !== cancelRef.current) {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onConfirm]);

  useEscapeLayer(open, () => {
    if (!busy) onCancel();
  });

  if (!open) return null;

  const confirmVariant =
    tone === "danger" ? "danger" : tone === "warning" ? "primary" : "primary";

  return (
    <Portal>
      <div className="fixed inset-0 z-[260] flex items-center justify-center p-4">
        <button
          type="button"
          className="absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity"
          aria-label="Dismiss"
          disabled={busy}
          onClick={onCancel}
        />
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          className="relative z-10 w-full max-w-[400px] overflow-hidden rounded-[var(--z-radius-lg)] border border-[var(--z-border-strong)] bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),var(--z-shadow)] z-scale-in"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-[image:var(--z-grad-primary)] opacity-85"
          />
          <div className="flex items-start gap-3.5">
            <div
              className={[
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border",
                tone === "danger"
                  ? "border-[var(--z-danger)]/35 bg-[var(--z-danger-soft)] text-[var(--z-danger)]"
                  : tone === "warning"
                    ? "border-[var(--z-warning)]/35 bg-[color-mix(in_srgb,var(--z-warning)_14%,transparent)] text-[var(--z-warning)]"
                    : "border-[var(--z-border-strong)] bg-[image:var(--z-grad-soft)] text-[var(--z-accent)]",
              ].join(" ")}
            >
              <ToneGlyph tone={tone} />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <h2
                id={titleId}
                className="text-[16px] font-semibold leading-snug tracking-[-0.015em] text-[var(--z-text)]"
              >
                {title}
              </h2>
              {description ? (
                <p
                  id={descId}
                  className="mt-1 text-[13px] leading-relaxed text-[var(--z-muted)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
          </div>

          {contextPreview ? (
            <div className="mt-3.5 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-2.5 text-[12px] leading-snug text-[var(--z-text)]">
              {contextPreview}
            </div>
          ) : null}

          <div className="mt-5 flex items-center justify-end gap-2">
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

type PromptProps = {
  open: boolean;
  title: string;
  description?: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  multiline?: boolean;
  maxLength?: number;
  allowEmpty?: boolean;
  busy?: boolean;
  onConfirm: (value: string) => void;
  onCancel: () => void;
};

/**
 * In-app structured input sheet — replaces window.prompt across chats, groups, and posts.
 */
export function PromptDialog({
  open,
  title,
  description,
  initialValue = "",
  placeholder = "",
  confirmLabel = "Save",
  cancelLabel = "Cancel",
  multiline = false,
  maxLength = 220,
  allowEmpty = false,
  busy = false,
  onConfirm,
  onCancel,
}: PromptProps) {
  const titleId = useId();
  const descId = useId();
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    if (!open) return;
    setValue(initialValue);
    const t = window.setTimeout(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 30);
    return () => window.clearTimeout(t);
  }, [open, initialValue]);

  useEscapeLayer(open, () => {
    if (!busy) onCancel();
  });

  if (!open) return null;

  const trimmed = value.trim();
  const canSubmit = !busy && (allowEmpty || trimmed.length > 0);

  const submit = () => {
    if (!canSubmit) return;
    onConfirm(allowEmpty ? value : trimmed);
  };

  return (
    <Portal>
      <div className="fixed inset-0 z-[260] flex items-center justify-center p-4">
        <button
          type="button"
          className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
          aria-label="Dismiss"
          disabled={busy}
          onClick={onCancel}
        />
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="relative z-10 w-full max-w-[420px] overflow-hidden rounded-[var(--z-radius-lg)] border border-[var(--z-border-strong)] bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),var(--z-shadow)] z-scale-in"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-[image:var(--z-grad-primary)] opacity-85"
          />
          <div className="flex items-center justify-between gap-2">
            <h2
              id={titleId}
              className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--z-text)]"
            >
              {title}
            </h2>
            {maxLength ? (
              <span className="font-mono text-[11px] tabular-nums text-[var(--z-muted)]">
                {value.length}/{maxLength}
              </span>
            ) : null}
          </div>
          {description ? (
            <p
              id={descId}
              className="mt-1 text-[13px] leading-relaxed text-[var(--z-muted)]"
            >
              {description}
            </p>
          ) : null}

          <div className="mt-3.5">
            {multiline ? (
              <textarea
                ref={(el) => {
                  inputRef.current = el;
                }}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={placeholder}
                maxLength={maxLength}
                rows={4}
                disabled={busy}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    submit();
                  }
                }}
                className="w-full resize-none rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-bg)] px-3.5 py-2.5 text-sm text-[var(--z-text)] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--z-muted)] focus:border-[var(--z-accent)] focus:shadow-[0_0_0_3px_var(--z-ring)]"
              />
            ) : (
              <input
                ref={(el) => {
                  inputRef.current = el;
                }}
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={placeholder}
                maxLength={maxLength}
                disabled={busy}
                className="h-10 w-full rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-bg)] px-3.5 text-sm text-[var(--z-text)] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--z-muted)] focus:border-[var(--z-accent)] focus:shadow-[0_0_0_3px_var(--z-ring)]"
              />
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={onCancel}
            >
              {cancelLabel}
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {busy ? "Saving…" : confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </Portal>
  );
}

/**
 * Two-step inline confirm micro-widget for list rows and quick actions.
 * Prevents accidental destructive taps without opening a blocking modal.
 */
export function InlineConfirmButton({
  label,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  disabled = false,
  className = "",
  onConfirm,
}: {
  label: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  disabled?: boolean;
  className?: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 3500);
    return () => window.clearTimeout(t);
  }, [armed]);

  if (!armed) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setArmed(true);
        }}
        className={[
          "rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40",
          tone === "danger"
            ? "text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
            : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
          className,
        ].join(" ")}
      >
        {label}
      </button>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)] p-0.5 z-scale-in"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
        className={[
          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
          tone === "danger"
            ? "bg-[var(--z-danger)] text-white"
            : "bg-[var(--z-accent)] text-[var(--z-ink-fg)]",
        ].join(" ")}
      >
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--z-muted)] hover:text-[var(--z-text)]"
      >
        {cancelLabel}
      </button>
    </span>
  );
}
