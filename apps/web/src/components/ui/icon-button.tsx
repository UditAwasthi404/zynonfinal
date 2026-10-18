import type { ButtonHTMLAttributes, ReactNode } from "react";

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  "aria-label": string;
  children: ReactNode;
  size?: "md" | "lg";
  variant?: "ghost" | "soft" | "solid";
};

const variants = {
  ghost: "text-[var(--z-text)] hover:bg-[var(--z-hover)]",
  soft: "bg-[var(--z-surface-soft)] text-[var(--z-text)] hover:bg-[var(--z-accent)] hover:text-[var(--z-accent-ink)]",
  solid:
    "bg-[var(--z-accent)] text-[var(--z-accent-ink)] border-[1.5px] border-[var(--z-border-strong)] shadow-[var(--z-shadow-soft)] hover:brightness-95",
};

export function IconButton({
  children,
  className = "",
  size = "md",
  variant = "ghost",
  type = "button",
  ...props
}: IconButtonProps) {
  const dim = size === "lg" ? "h-11 w-11" : "h-10 w-10";
  return (
    <button
      type={type}
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-[var(--z-radius)] border-[1.5px] border-transparent transition-[background-color,color,transform,box-shadow] duration-[var(--z-dur-press)] ease-[var(--z-ease)] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-40",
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
