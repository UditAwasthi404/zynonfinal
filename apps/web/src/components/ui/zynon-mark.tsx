import type { ImgHTMLAttributes } from "react";

/** Zynon brand mark — rounded logo tile from `apps/zynon-logo`. */
export function ZynonMark({
  className,
  title,
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt"> & { title?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/zynon-mark.png"
      alt={title ?? ""}
      title={title}
      draggable={false}
      className={["select-none object-contain", className].filter(Boolean).join(" ")}
      aria-hidden={title ? undefined : true}
      {...props}
    />
  );
}
