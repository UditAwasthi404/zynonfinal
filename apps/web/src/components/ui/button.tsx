import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

const styles: Record<Variant, string> = {
  primary:
    "bg-[image:var(--z-grad-primary)] text-white border border-white/15 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),0_6px_18px_-4px_rgba(215,25,33,0.45)] hover:brightness-105 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_8px_22px_-4px_rgba(215,25,33,0.55)]",
  secondary:
    "bg-[var(--z-surface)] bg-[image:var(--z-grad-surface)] text-[var(--z-text)] border border-[var(--z-border-strong)] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),var(--z-shadow-soft)] hover:bg-[var(--z-hover)] hover:border-[var(--z-accent)]/55",
  danger:
    "bg-[var(--z-danger)] text-white border border-white/15 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2),0_6px_16px_-4px_rgba(225,29,72,0.4)] hover:brightness-105",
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
        "inline-flex items-center justify-center gap-2 font-semibold tracking-[-0.01em] transition-[opacity,transform,background-color,border-color,box-shadow,filter] duration-[var(--z-dur-press)] ease-[var(--z-ease)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        styles[variant],
        sizes[size],
        className,
      ].join(" ")}
      {...props}
    />
  );
});
