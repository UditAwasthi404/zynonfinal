import { cld } from "@/lib/media-url";

type AvatarProps = {
  src: string | null | undefined;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
};

/** Cloudinary width per size (2× the CSS box for retina). */
const pixelWidth = { sm: 64, md: 96, lg: 300, xl: 300 } as const;

const sizes = {
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-[77px] w-[77px] text-2xl md:h-[150px] md:w-[150px] md:text-5xl",
  xl: "h-[150px] w-[150px] text-5xl",
};

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const initial = (name.trim()[0] || "?").toUpperCase();
  const resolved = cld(src, { w: pixelWidth[size] });

  if (resolved) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resolved}
        alt={name}
        loading={size === "sm" || size === "md" ? "lazy" : "eager"}
        decoding="async"
        className={[
          "shrink-0 rounded-full object-cover bg-[var(--z-surface-soft)]",
          sizes[size],
          className,
        ].join(" ")}
      />
    );
  }

  return (
    <div
      className={[
        "flex shrink-0 items-center justify-center rounded-full bg-[var(--z-surface-soft)] font-semibold text-[var(--z-muted)]",
        sizes[size],
        className,
      ].join(" ")}
      aria-label={name}
    >
      {initial}
    </div>
  );
}
