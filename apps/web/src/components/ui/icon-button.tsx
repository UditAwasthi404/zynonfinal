import type { ButtonHTMLAttributes, ReactNode } from "react";

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Required for accessibility — every control must have a name. */
  "aria-label": string;
  children: ReactNode;
  size?: "md" | "lg";
  variant?: "ghost" | "soft" | "solid";
};

const variants = {
  ghost:
    "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
  soft: "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:bg-[var(--z-accent-soft)] hover:text-[var(--z-accent)]",
  solid:
    "bg-[var(--z-accent)] text-[var(--z-ink-fg)] hover:bg-[var(--z-accent-hover)]",
};

/**
 * 44×44 minimum tap target with pressed feedback.
 */
export function IconButton({
  children,
  className = "",
  size = "md",
  variant = "ghost",
  type = "button",
  ...props
}: IconButtonProps) {
  const dim = size === "lg" ? "h-12 w-12" : "h-11 w-11";
  return (
    <button
      type={type}
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-full transition-[background-color,color,transform,opacity] duration-[var(--z-dur-press)] ease-[var(--z-ease-standard)] active:scale-[0.97] active:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100",
        dim,
        variants[variant],
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
