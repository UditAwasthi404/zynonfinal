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
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-[var(--z-muted)]">
        {label}
      </span>
      {children}
      {hint && !error ? (
        <span className="mt-1.5 block text-xs text-[var(--z-muted)]">{hint}</span>
      ) : null}
      {error ? (
        <span className="mt-1.5 block text-xs text-[var(--z-danger)]">{error}</span>
      ) : null}
    </label>
  );
}

const base =
  "w-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3.5 text-[15px] text-[var(--z-text)] outline-none transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[var(--z-muted)] focus:border-[var(--z-border-strong)] focus:ring-[2px] focus:ring-[var(--z-ring)]";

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
