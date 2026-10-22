/** Encode / decode music metadata stored in ChatMessage.text for MUSIC type. */

export type MusicMessageMeta = {
  title: string;
  artist: string;
  artworkUrl?: string | null;
  trackId?: string | null;
  /** Listen-together session: everyone who joins hears the same position,
   *  clocked from the message's createdAt. */
  together?: boolean;
};

export function encodeMusicMessageMeta(meta: MusicMessageMeta): string {
  return JSON.stringify({
    v: 1,
    kind: "music",
    title: meta.title,
    artist: meta.artist,
    artworkUrl: meta.artworkUrl ?? null,
    trackId: meta.trackId ?? null,
    ...(meta.together ? { together: true } : {}),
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
        together: o.together === true,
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

/** A listen-together session stays joinable for 3 plays or 10 minutes. */
export function listenTogetherState(createdAt: string, durationMs?: number | null, now = Date.now()) {
  const start = Date.parse(createdAt);
  const dur = durationMs && durationMs > 0 ? durationMs : 30_000;
  const elapsed = Math.max(0, now - start);
  const live = elapsed < Math.max(dur * 3, 10 * 60_000);
  return { live, positionSec: (elapsed % dur) / 1000 };
}
