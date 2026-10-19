import type { ReactNode, SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & {
  size?: number | string;
  title?: string;
};

function Glyph({
  size = 16,
  className,
  title,
  children,
  ...rest
}: Props & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function BoltIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M13 2 4 14h7l-1 8 10-14h-7l0-6z" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

export function ChartIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M4 19V9M12 19V5M20 19v-7" />
      <path d="M3 19h18" />
    </Glyph>
  );
}

export function MusicIcon(props: Props) {
  return (
    <Glyph {...props}>
      <circle cx="8" cy="18" r="2.5" />
      <circle cx="18" cy="16" r="2.5" />
      <path d="M10.5 18V6l10-2v12" />
    </Glyph>
  );
}

export function HeartIcon(props: Props & { filled?: boolean }) {
  const { filled, ...rest } = props;
  return (
    <Glyph {...rest} strokeWidth={filled ? 0 : 1.9}>
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        fill={filled ? "currentColor" : "none"}
      />
    </Glyph>
  );
}

export function MegaphoneIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M3 11v2a2 2 0 0 0 2 2h1l6 4V5L6 9H5a2 2 0 0 0-2 2z" />
      <path d="M15 9.5a4 4 0 0 1 0 5" />
      <path d="M17.5 7a7 7 0 0 1 0 10" />
    </Glyph>
  );
}

export function GradCapIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M2 9l10-5 10 5-10 5L2 9z" />
      <path d="M6 11.5v4.5c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
      <path d="M22 9v6" />
    </Glyph>
  );
}

export function HandsIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M8 13v-2a2 2 0 0 1 4 0v2" />
      <path d="M12 13v-1.5a2 2 0 0 1 4 0V14" />
      <path d="M16 14v-1a2 2 0 0 1 4 0v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2.5a2 2 0 0 1 4 0V13" />
    </Glyph>
  );
}

export function BlendIcon(props: Props) {
  return (
    <Glyph {...props}>
      <circle cx="9" cy="12" r="5" />
      <circle cx="15" cy="12" r="5" />
    </Glyph>
  );
}

export function LockIcon(props: Props) {
  return (
    <Glyph {...props}>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Glyph>
  );
}

export function PinIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </Glyph>
  );
}

export function GhostIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M5 10a7 7 0 0 1 14 0v9l-2.5-1.5L14 19l-2-1.5L10 19l-2.5-1.5L5 19V10z" />
      <circle cx="9.5" cy="11" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="11" r="1" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

export function MoonIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M20 14.5A7.5 7.5 0 1 1 9.5 4 6 6 0 0 0 20 14.5z" />
    </Glyph>
  );
}

export function FlameIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M12 3c2 3 1 5.5-.5 7C14 9 17 11 17 15a5 5 0 1 1-10 0c0-3 2-5.5 3.5-7C9 10 10 7 12 3z" />
    </Glyph>
  );
}

export function HourglassIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M6 3h12M6 21h12" />
      <path d="M7 3c0 4 3 5 5 7s5 3 5 7M17 3c0 4-3 5-5 7s-5 3-5 7" />
    </Glyph>
  );
}

export function CameraIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.2" />
    </Glyph>
  );
}

export function ImageIcon(props: Props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m21 15-5-5-8 8" />
    </Glyph>
  );
}

export function EyeIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </Glyph>
  );
}

export function CommentIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M20.656 17.008a9.993 9.993 0 1 0-3.59 3.615L22 22Z" />
    </Glyph>
  );
}

export function BookmarkIcon(props: Props & { filled?: boolean }) {
  const { filled, ...rest } = props;
  return (
    <Glyph
      {...rest}
      strokeWidth={filled ? 0 : 1.9}
      style={filled ? { fill: "currentColor", ...rest.style } : rest.style}
    >
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
    </Glyph>
  );
}

export function StarIcon(props: Props & { filled?: boolean }) {
  const { filled, ...rest } = props;
  return (
    <Glyph
      {...rest}
      strokeWidth={filled ? 0 : 1.9}
      style={filled ? { fill: "currentColor", ...rest.style } : rest.style}
    >
      <path d="m12 3 2.6 5.7 6.2.7-4.6 4.2 1.3 6.1L12 16.9 6.5 19.7l1.3-6.1L3.2 9.4l6.2-.7L12 3z" />
    </Glyph>
  );
}

export function CheckIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M5 12.5 10 17l9-10" />
    </Glyph>
  );
}

export function CloseIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Glyph>
  );
}

export function PlusIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M12 5v14M5 12h14" />
    </Glyph>
  );
}

export function WaveIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M7 11c0-2 1.2-3.5 3-3.5S13 9 13 11v6" />
      <path d="M13 12c0-1.8 1.2-3 2.8-3S19 10.2 19 12v5" />
      <path d="M7 14v3a4 4 0 0 0 4 4h1" />
      <path d="M7 8V6.5A2.5 2.5 0 0 1 9.5 4" />
    </Glyph>
  );
}

export function MailIcon(props: Props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 7 9-7" />
    </Glyph>
  );
}

export function UsersIcon(props: Props) {
  return (
    <Glyph {...props}>
      <circle cx="9" cy="8" r="3" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M3 19c0-3 2.5-5 6-5s6 2 6 5" />
      <path d="M15 14.5c2.2.3 4 1.8 4 4.5" />
    </Glyph>
  );
}

export function StickerIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M12 3a9 9 0 0 1 9 9c0 2.2-.8 3.5-2.5 5.2L14 21H12A9 9 0 0 1 12 3z" />
      <path d="M14 21v-4a3 3 0 0 1 3-3h4" />
      <circle cx="9" cy="11" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11" r="1" fill="currentColor" stroke="none" />
      <path d="M9.5 14.5c.8.8 1.8 1.2 2.5 1.2s1.7-.4 2.5-1.2" />
    </Glyph>
  );
}

export function PencilIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="m13 7 4 4" />
    </Glyph>
  );
}

export function ThumbsUpIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3z" />
      <path d="M7 11 11 4a2 2 0 0 1 2 2v3h5.2a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 17.2 20H7" />
    </Glyph>
  );
}

export function ThumbsDownIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M7 13V4H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h3z" />
      <path d="M7 13 11 20a2 2 0 0 0 2-2v-3h5.2a2 2 0 0 0 2-2.3l-1-6A2 2 0 0 0 17.2 4H7" />
    </Glyph>
  );
}

export function WarningIcon(props: Props) {
  return (
    <Glyph {...props}>
      <path d="M12 3 2 20h20L12 3z" />
      <path d="M12 10v4M12 17h.01" />
    </Glyph>
  );
}

export function SmileIcon(props: Props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 10h.01M15.5 10h.01" />
      <path d="M8.5 14.5c1.2 1.3 2.5 2 3.5 2s2.3-.7 3.5-2" />
    </Glyph>
  );
}
