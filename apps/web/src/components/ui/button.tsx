import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

const styles: Record<Variant, string> = {
  primary:
    "bg-[var(--z-text)] text-[var(--z-bg)] border border-transparent hover:opacity-90",
  secondary:
    "bg-transparent text-[var(--z-text)] border border-[var(--z-border-strong)] hover:bg-[var(--z-hover)]",
  danger:
    "bg-[var(--z-danger)] text-white border border-transparent hover:opacity-90",
  ghost:
    "bg-transparent text-[var(--z-text)] border border-transparent hover:bg-[var(--z-hover)]",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3.5 text-[12px] rounded-[8px]",
  md: "h-10 px-4 text-[13px] rounded-[10px]",
  lg: "h-11 px-5 text-[14px] rounded-[12px]",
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
        "inline-flex items-center justify-center gap-2 font-semibold tracking-[-0.01em] transition-[opacity,transform,background-color,border-color] duration-[var(--z-dur-press)] ease-[var(--z-ease)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        styles[variant],
        sizes[size],
        className,
      ].join(" ")}
      {...props}
    />
  );
});
