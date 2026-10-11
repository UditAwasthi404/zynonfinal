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
      <span className="mb-1.5 block text-sm font-medium text-[var(--ig-text)]">
        {label}
      </span>
      {children}
      {hint && !error ? (
        <span className="mt-1.5 block text-xs text-[var(--ig-muted)]">{hint}</span>
      ) : null}
      {error ? (
        <span className="mt-1.5 block text-xs text-[#ed4956]">{error}</span>
      ) : null}
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={[
        "h-11 w-full rounded-lg border border-[var(--ig-border)] bg-[#fafafa] px-3 text-[15px] text-[var(--ig-text)] outline-none transition focus:border-[var(--ig-blue)] focus:bg-white",
        props.className ?? "",
      ].join(" ")}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={[
        "min-h-24 w-full rounded-lg border border-[var(--ig-border)] bg-[#fafafa] px-3 py-2.5 text-[15px] text-[var(--ig-text)] outline-none transition focus:border-[var(--ig-blue)] focus:bg-white",
        props.className ?? "",
      ].join(" ")}
    />
  );
}
