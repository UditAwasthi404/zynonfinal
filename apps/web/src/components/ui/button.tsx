import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const styles: Record<Variant, string> = {
  primary:
    "bg-[var(--ig-blue)] text-white hover:bg-[var(--ig-blue-hover)] disabled:bg-[var(--ig-blue)]/50",
  secondary:
    "bg-[var(--ig-row-hover)] text-[var(--ig-text)] hover:bg-[#ebebeb]",
  danger: "bg-[#ed4956] text-white hover:bg-[#d93a47]",
  ghost: "bg-transparent text-[var(--ig-blue)] hover:bg-[var(--ig-row-hover)]",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      className={[
        "inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed",
        styles[variant],
        className,
      ].join(" ")}
      {...props}
    />
  );
}
