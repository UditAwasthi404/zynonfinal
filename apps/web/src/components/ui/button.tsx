import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

const styles: Record<Variant, string> = {
  primary:
    "bg-[var(--z-accent)] text-[var(--z-accent-ink)] shadow-sm hover:bg-[var(--z-accent-hover)]",
  secondary:
    "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:opacity-90",
  danger:
    "bg-[var(--z-text)] text-[var(--z-bg)] hover:opacity-90",
  ghost:
    "bg-transparent text-[var(--z-text)] hover:bg-[var(--z-hover)]",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3.5 text-[12px] rounded-full",
  md: "h-10 px-4 text-[13px] rounded-full",
  lg: "h-11 px-5 text-[15px] rounded-full",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: Variant;
    size?: Size;
  }
>(function Button(
  { variant = "primary", size = "md", className = "", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={[
        "inline-flex items-center justify-center gap-2 font-semibold tracking-[-0.01em] transition-[opacity,transform,background-color] duration-[var(--z-dur-press)] ease-[var(--z-ease)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        styles[variant],
        sizes[size],
        className,
      ].join(" ")}
      {...props}
    />
  );
});
