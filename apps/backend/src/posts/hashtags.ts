/** Extract unique lowercase hashtag names from caption text (no #). */
export function extractHashtagNames(caption: string | null | undefined): string[] {
  if (!caption) return [];
  const found = caption.match(/(^|[^A-Za-z0-9_])#([A-Za-z0-9_]{1,50})/g) ?? [];
  const names = new Set<string>();
  for (const raw of found) {
    const m = raw.match(/#([A-Za-z0-9_]{1,50})/);
    if (m?.[1]) names.add(m[1].toLowerCase());
  }
  return [...names];
}
