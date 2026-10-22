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
      <span className="mb-2 block text-[13px] font-semibold tracking-[-0.01em] text-[var(--z-muted)] transition-colors group-focus-within/field:text-[var(--z-accent-text)]">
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
  // Soft Studio filled field: soft surface at rest, white + accent ring on focus.
  "w-full border border-transparent bg-[var(--z-surface-soft)] px-4 text-[15px] text-[var(--z-text)] outline-none transition-[border-color,box-shadow,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[var(--z-muted)] hover:bg-[var(--z-hover)] focus:border-[var(--z-accent)] focus:bg-[var(--z-surface)] focus:ring-[3px] focus:ring-[var(--z-ring)]";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={["h-12 rounded-[16px]", base, props.className ?? ""].join(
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
        "min-h-24 rounded-[16px] py-3",
        base,
        props.className ?? "",
      ].join(" ")}
    />
  );
}
