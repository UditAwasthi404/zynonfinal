import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md" | "lg";

// Soft Studio: flat fills, pill shapes, one soft shadow — no gradients or glows.
const styles: Record<Variant, string> = {
  primary:
    "bg-[var(--z-accent)] text-white border border-transparent shadow-[0_1px_2px_rgba(16,16,24,0.08),0_6px_16px_-8px_color-mix(in_srgb,var(--z-accent)_60%,transparent)] hover:brightness-[1.06]",
  secondary:
    "bg-[var(--z-surface-soft)] text-[var(--z-text)] border border-transparent hover:bg-[var(--z-hover)]",
  danger:
    "bg-[var(--z-danger)] text-white border border-transparent shadow-[0_1px_2px_rgba(16,16,24,0.08)] hover:brightness-[1.06]",
  ghost:
    "bg-transparent text-[var(--z-text)] border border-transparent hover:bg-[var(--z-hover)]",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[13px] rounded-full",
  md: "h-11 px-5 text-[14px] rounded-full",
  lg: "h-12 px-6 text-[15px] rounded-full",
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
