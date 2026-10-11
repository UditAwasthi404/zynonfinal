type AvatarProps = {
  src: string | null | undefined;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
};

const sizes = {
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-[77px] w-[77px] text-2xl md:h-[150px] md:w-[150px] md:text-5xl",
  xl: "h-[150px] w-[150px] text-5xl",
};

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const initial = (name.trim()[0] || "?").toUpperCase();

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        className={[
          "shrink-0 rounded-full object-cover bg-[var(--ig-row-hover)]",
          sizes[size],
          className,
        ].join(" ")}
      />
    );
  }

  return (
    <div
      className={[
        "flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#f09433] via-[#e6683c] to-[#bc1888] font-semibold text-white",
        sizes[size],
        className,
      ].join(" ")}
      aria-label={name}
    >
      {initial}
    </div>
  );
}
