/** Encode / decode music metadata stored in ChatMessage.text for MUSIC type. */

export type MusicMessageMeta = {
  title: string;
  artist: string;
  artworkUrl?: string | null;
  trackId?: string | null;
};

export function encodeMusicMessageMeta(meta: MusicMessageMeta): string {
  return JSON.stringify({
    v: 1,
    kind: "music",
    title: meta.title,
    artist: meta.artist,
    artworkUrl: meta.artworkUrl ?? null,
    trackId: meta.trackId ?? null,
  });
}

export function decodeMusicMessageMeta(
  text: string | null | undefined,
): MusicMessageMeta | null {
  if (!text?.trim()) return null;
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    if (
      o &&
      (o.kind === "music" || o.v === 1) &&
      typeof o.title === "string" &&
      o.title.trim()
    ) {
      return {
        title: o.title.trim(),
        artist: typeof o.artist === "string" ? o.artist : "",
        artworkUrl:
          typeof o.artworkUrl === "string" ? o.artworkUrl : null,
        trackId: typeof o.trackId === "string" ? o.trackId : null,
      };
    }
  } catch {
    /* fall through */
  }
  // Fallback: "Title · Artist"
  const parts = text.split(" · ");
  if (parts.length >= 2 && parts[0]!.trim()) {
    return {
      title: parts[0]!.trim(),
      artist: parts.slice(1).join(" · ").trim(),
    };
  }
  return { title: text.trim(), artist: "" };
}

export function musicMessagePreview(
  text: string | null | undefined,
): string {
  const meta = decodeMusicMessageMeta(text);
  if (!meta) return "Music";
  return meta.artist ? `${meta.title} · ${meta.artist}` : meta.title;
}
