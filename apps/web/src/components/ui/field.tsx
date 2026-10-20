import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="group/field block">
      <span className="mb-1.5 block text-xs font-semibold tracking-[-0.01em] text-[var(--z-muted)] transition-colors group-focus-within/field:text-[var(--z-accent)]">
        {label}
      </span>
      {children}
      {hint && !error ? (
        <span className="mt-1.5 block text-xs text-[var(--z-muted)]">{hint}</span>
      ) : null}
      {error ? (
        <span className="mt-1.5 block text-xs font-medium text-[var(--z-danger)]">{error}</span>
      ) : null}
    </label>
  );
}

const base =
  "w-full border border-[var(--z-border)] bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] px-3.5 text-[14px] text-[var(--z-text)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),var(--z-shadow-soft)] outline-none transition-[border-color,box-shadow,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[var(--z-muted)] hover:border-[var(--z-border-strong)] focus:border-[var(--z-accent)] focus:ring-[3px] focus:ring-[var(--z-ring)]";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={["h-11 rounded-[var(--z-radius-sm)]", base, props.className ?? ""].join(
        " ",
      )}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={[
        "min-h-24 rounded-[var(--z-radius-sm)] py-2.5",
        base,
        props.className ?? "",
      ].join(" ")}
    />
  );
}
