/**
 * Pure helpers that turn Deezer / iTunes payloads into one track shape.
 * Kept free of Nest / fetch so they are unit-testable.
 */

export type MusicSource = 'deezer' | 'itunes';

export const MUSIC_SOURCES: readonly MusicSource[] = ['deezer', 'itunes'];

export type MusicTrackDto = {
  /** Namespaced id, e.g. `deezer:3135556` (fits profileMusicVideoId). */
  id: string;
  source: MusicSource;
  /** Raw provider track id. */
  sourceId: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  /** ~30s MP3 (Deezer, signed + expiring) or M4A (iTunes). */
  previewUrl: string | null;
  durationSec: number | null;
  /** Provider track page. */
  url: string | null;
  /** @deprecated legacy aliases kept for existing web clients */
  videoId: string;
  /** @deprecated use artworkUrl */
  thumbnailUrl: string | null;
};

export type DeezerTrack = {
  id?: number | string;
  title?: string;
  title_short?: string;
  link?: string;
  duration?: number;
  preview?: string;
  readable?: boolean;
  artist?: { name?: string };
  album?: {
    title?: string;
    cover_medium?: string;
    cover_big?: string;
    cover?: string;
  };
};

export type ItunesTrack = {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackViewUrl?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  trackTimeMillis?: number;
};

export function musicId(source: MusicSource, sourceId: string | number) {
  return `${source}:${sourceId}`;
}

/** Parse `deezer:123` / `itunes:456`; also accepts `{source,id}` pairs. */
export function parseMusicId(
  raw: string,
  fallbackSource?: string,
): { source: MusicSource; sourceId: string } | null {
  const value = raw.trim();
  const m = /^(deezer|itunes):(\d{1,20})$/.exec(value);
  if (m) return { source: m[1] as MusicSource, sourceId: m[2] };
  if (
    /^\d{1,20}$/.test(value) &&
    fallbackSource &&
    (MUSIC_SOURCES as readonly string[]).includes(fallbackSource)
  ) {
    return { source: fallbackSource as MusicSource, sourceId: value };
  }
  return null;
}

function cleanText(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
}

function httpsUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s) return null;
  if (s.startsWith('https://')) return s;
  if (s.startsWith('http://')) return `https://${s.slice('http://'.length)}`;
  return null;
}

export function normalizeDeezerTrack(t: DeezerTrack): MusicTrackDto | null {
  if (t == null || t.id == null) return null;
  if (t.readable === false) return null;
  const sourceId = String(t.id);
  if (!/^\d+$/.test(sourceId)) return null;
  const title = cleanText(t.title) || cleanText(t.title_short);
  if (!title) return null;
  const id = musicId('deezer', sourceId);
  const artworkUrl =
    httpsUrl(t.album?.cover_big) ??
    httpsUrl(t.album?.cover_medium) ??
    httpsUrl(t.album?.cover);
  return {
    id,
    source: 'deezer',
    sourceId,
    title,
    artist: cleanText(t.artist?.name) || 'Unknown artist',
    album: cleanText(t.album?.title) || null,
    artworkUrl,
    previewUrl: httpsUrl(t.preview),
    durationSec:
      typeof t.duration === 'number' && t.duration > 0
        ? Math.round(t.duration)
        : null,
    url: httpsUrl(t.link) ?? `https://www.deezer.com/track/${sourceId}`,
    videoId: id,
    thumbnailUrl: artworkUrl,
  };
}

export function normalizeItunesTrack(t: ItunesTrack): MusicTrackDto | null {
  if (t == null || t.trackId == null) return null;
  if (t.wrapperType && t.wrapperType !== 'track') return null;
  if (t.kind && t.kind !== 'song') return null;
  const sourceId = String(t.trackId);
  const title = cleanText(t.trackName);
  if (!title) return null;
  const id = musicId('itunes', sourceId);
  const art100 = httpsUrl(t.artworkUrl100) ?? httpsUrl(t.artworkUrl60);
  // iTunes artwork URLs encode their size; ask for a sharper square.
  const artworkUrl = art100
    ? art100.replace(/\/\d+x\d+bb\.(jpg|png)$/i, '/300x300bb.$1')
    : null;
  return {
    id,
    source: 'itunes',
    sourceId,
    title,
    artist: cleanText(t.artistName) || 'Unknown artist',
    album: cleanText(t.collectionName) || null,
    artworkUrl,
    previewUrl: httpsUrl(t.previewUrl),
    durationSec:
      typeof t.trackTimeMillis === 'number' && t.trackTimeMillis > 0
        ? Math.round(t.trackTimeMillis / 1000)
        : null,
    url: httpsUrl(t.trackViewUrl),
    videoId: id,
    thumbnailUrl: artworkUrl,
  };
}

/** Normalize a provider list, drop junk + tracks without a preview, dedupe. */
export function normalizeTrackList<T>(
  rows: unknown,
  normalize: (row: T) => MusicTrackDto | null,
  limit: number,
): MusicTrackDto[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: MusicTrackDto[] = [];
  for (const row of rows as T[]) {
    const track = normalize(row);
    if (!track || !track.previewUrl || seen.has(track.id)) continue;
    seen.add(track.id);
    out.push(track);
    if (out.length >= limit) break;
  }
  return out;
}

/** `Title · Artist` label used for reels / stories / notes. */
export function musicLabel(track: Pick<MusicTrackDto, 'title' | 'artist'>) {
  return `${track.title} · ${track.artist}`;
}

/** Hosts we are willing to download previews from (SSRF guard). */
export function isAllowedPreviewHost(url: string): boolean {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    host = u.hostname.toLowerCase();
  } catch {
    return false;
  }
  return (
    host.endsWith('.dzcdn.net') ||
    host === 'audio-ssl.itunes.apple.com' ||
    host.endsWith('.itunes.apple.com') ||
    host.endsWith('.mzstatic.com')
  );
}
