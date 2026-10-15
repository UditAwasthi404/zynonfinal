import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

const styles: Record<Variant, string> = {
  primary:
    "bg-[var(--z-accent)] text-[var(--z-ink-fg)] hover:bg-[var(--z-accent-hover)] shadow-[var(--z-shadow-soft)]",
  secondary:
    "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:bg-[var(--z-accent-soft)] hover:text-[var(--z-accent)]",
  danger: "bg-[var(--z-danger)] text-white hover:opacity-90",
  ghost:
    "bg-transparent text-[var(--z-accent)] hover:bg-[var(--z-accent-soft)]",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-sm",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <button
      className={[
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.01em] transition-[background-color,transform,opacity,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        styles[variant],
        sizes[size],
        className,
      ].join(" ")}
      {...props}
    />
  );
}
