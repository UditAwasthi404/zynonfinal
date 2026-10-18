const PATHS = {
  feed: "M4 5h16v14H4zM4 9h16M8 13h8M8 16h5",
  search: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm9 16-4.3-4.3",
  chat: "M4 12a8 8 0 0 1 8-8 8 8 0 0 1 0 16c-1.4 0-2.7-.3-3.9-1L4 20l1-3.9A8 8 0 0 1 4 12z",
  bell: "M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z",
} as const;

export type EmptyIconName = keyof typeof PATHS;

/** Outline glyph sized for <EmptyState icon>. */
export function EmptyIcon({ name }: { name: EmptyIconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-7 w-7"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
