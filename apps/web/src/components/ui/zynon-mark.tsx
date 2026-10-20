import type { SVGProps } from "react";

/** Glyph-widget brand mark — monochrome LED rings + dot-matrix Z. */
export function ZynonMark({
  className,
  title,
  ...props
}: SVGProps<SVGSVGElement> & { title?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <circle cx="32" cy="32" r="29.25" stroke="currentColor" strokeWidth="1.25" opacity="0.22" />
      <circle cx="32" cy="32" r="23.5" stroke="currentColor" strokeWidth="1" opacity="0.38" />
      <circle cx="32" cy="32" r="17.75" stroke="currentColor" strokeWidth="0.9" opacity="0.55" />

      <circle cx="32" cy="5.5" r="1.15" fill="currentColor" />
      <circle cx="58.5" cy="32" r="1.15" fill="currentColor" />
      <circle cx="32" cy="58.5" r="1.15" fill="currentColor" />
      <circle cx="5.5" cy="32" r="1.15" fill="currentColor" />

      <path
        d="M46.8 14.2 A22 22 0 0 1 52.6 22.4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M17.2 49.8 A22 22 0 0 1 11.4 41.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.85"
      />

      <circle cx="22" cy="22" r="1.55" fill="currentColor" />
      <circle cx="26.5" cy="22" r="1.55" fill="currentColor" />
      <circle cx="31" cy="22" r="1.55" fill="currentColor" />
      <circle cx="35.5" cy="22" r="1.55" fill="currentColor" />
      <circle cx="40" cy="22" r="1.55" fill="currentColor" />
      <circle cx="37.75" cy="26.5" r="1.55" fill="currentColor" />
      <circle cx="34.5" cy="30.5" r="1.55" fill="currentColor" />
      <circle cx="31.25" cy="34.5" r="1.55" fill="currentColor" />
      <circle cx="28" cy="38.5" r="1.55" fill="currentColor" />
      <circle cx="22" cy="42" r="1.55" fill="currentColor" />
      <circle cx="26.5" cy="42" r="1.55" fill="currentColor" />
      <circle cx="31" cy="42" r="1.55" fill="currentColor" />
      <circle cx="35.5" cy="42" r="1.55" fill="currentColor" />
      <circle cx="40" cy="42" r="1.55" fill="currentColor" />

      <circle cx="20" cy="30" r="0.7" fill="currentColor" opacity="0.45" />
      <circle cx="44" cy="34" r="0.7" fill="currentColor" opacity="0.45" />
      <circle cx="26" cy="48" r="0.65" fill="currentColor" opacity="0.35" />
      <circle cx="40" cy="16" r="0.65" fill="currentColor" opacity="0.35" />
    </svg>
  );
}
