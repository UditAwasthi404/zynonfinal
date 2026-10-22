import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CloudinaryService } from '../storage/cloudinary.service';
import { ObjectStorageService } from '../storage/object-storage.service';
import {
  isAllowedPreviewHost,
  musicLabel,
  normalizeDeezerTrack,
  normalizeItunesTrack,
  normalizeTrackList,
  type DeezerTrack,
  type ItunesTrack,
  type MusicSource,
  type MusicTrackDto,
} from './music.normalize';

export type { MusicTrackDto } from './music.normalize';

export type MusicSuggestionSection = {
  id: 'trending' | 'india';
  title: string;
  tracks: MusicTrackDto[];
};

export type MusicImportResult = {
  track: MusicTrackDto;
  /** Durable URL (Cloudinary / bucket) — safe to store on a reel. */
  audioUrl: string;
  /** `Title · Artist` */
  audioTitle: string;
  storage: 'cloudinary' | 'bucket' | 'local';
};

const SEARCH_TTL_MS = 10 * 60_000;
const SUGGEST_TTL_MS = 30 * 60_000;
const IMPORT_TTL_MS = 24 * 60 * 60_000;
const CACHE_MAX = 300;
const FETCH_TIMEOUT_MS = 6_000;
const MAX_PREVIEW_BYTES = 4 * 1024 * 1024;

type CacheEntry<T> = { value: T; expiresAt: number };

/** Tiny TTL + size-bounded cache (Redis is not wired yet). */
class TtlCache<T> {
  private readonly map = new Map<string, CacheEntry<T>>();
  constructor(
    private readonly ttlMs: number,
    private readonly max = CACHE_MAX,
  ) {}
  get(key: string): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (Date.now() > hit.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }
  set(key: string, value: T) {
    if (this.map.size >= this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}

/**
 * Music search via the public Deezer API (no key), falling back to the
 * iTunes Search API. Both give ~30s previews. `importTrack` copies a preview
 * into our own storage so reels never depend on Deezer's expiring links.
 */
@Injectable()
export class MusicService {
  private readonly log = new Logger(MusicService.name);
  private readonly searchCache = new TtlCache<MusicTrackDto[]>(SEARCH_TTL_MS);
  private readonly suggestCache = new TtlCache<MusicSuggestionSection[]>(
    SUGGEST_TTL_MS,
    4,
  );
  private readonly importCache = new TtlCache<MusicImportResult>(IMPORT_TTL_MS);

  constructor(
    private readonly cloudinary: CloudinaryService,
    private readonly storage: ObjectStorageService,
  ) {}

  async search(query: string, limit = 12): Promise<MusicTrackDto[]> {
    const q = query.replace(/\s+/g, ' ').trim().slice(0, 100);
    if (q.length < 1) return [];
    const max = Math.min(Math.max(limit, 1), 25);
    const key = `${max}:${q.toLowerCase()}`;
    const cached = this.searchCache.get(key);
    if (cached) return cached;

    let items: MusicTrackDto[] = [];
    try {
      items = await this.searchDeezer(q, max);
    } catch (err) {
      this.log.warn(`Deezer search failed: ${errMsg(err)}`);
    }
    if (items.length === 0) {
      try {
        items = await this.searchItunes(q, max);
      } catch (err) {
        this.log.warn(`iTunes search failed: ${errMsg(err)}`);
        throw new BadGatewayException('Music search is unavailable right now');
      }
    }
    this.searchCache.set(key, items);
    return items;
  }

  /**
   * Picker suggestions shown before the user types: Deezer's worldwide chart
   * and a "Bollywood Top 50" playlist, each falling back to curated searches
   * (Deezer → iTunes via `search`). Cached for 30 minutes.
   */
  async suggestions(limit = 15): Promise<MusicSuggestionSection[]> {
    const max = Math.min(Math.max(limit, 1), 25);
    const key = String(max);
    const cached = this.suggestCache.get(key);
    if (cached) return cached;

    const [trending, india] = await Promise.all([
      this.firstNonEmpty([
        () => this.deezerTracks('https://api.deezer.com/chart/0/tracks', max),
        () => this.search('the weeknd', max),
      ]),
      this.firstNonEmpty([
        () => this.deezerPlaylistByName('Bollywood Top 50', max),
        () => this.search('bollywood hits', max),
        () => this.search('arijit singh', max),
      ]),
    ]);
    const sections: MusicSuggestionSection[] = [];
    if (trending.length) sections.push({ id: 'trending', title: 'Trending', tracks: trending });
    if (india.length) sections.push({ id: 'india', title: 'Popular in India', tracks: india });
    // Don't cache an empty result: providers may just be briefly down.
    if (sections.length) this.suggestCache.set(key, sections);
    return sections;
  }

  private async firstNonEmpty(
    sources: Array<() => Promise<MusicTrackDto[]>>,
  ): Promise<MusicTrackDto[]> {
    for (const load of sources) {
      try {
        const rows = await load();
        if (rows.length) return rows;
      } catch (err) {
        this.log.warn(`Music suggestions source failed: ${errMsg(err)}`);
      }
    }
    return [];
  }

  private async deezerTracks(url: string, limit: number) {
    const json = await this.getJson<{ data?: unknown; error?: unknown }>(
      `${url}?limit=${limit + 5}`,
    );
    if (json.error) throw new Error('Deezer returned an error payload');
    return normalizeTrackList<DeezerTrack>(json.data, normalizeDeezerTrack, limit);
  }

  private async deezerPlaylistByName(name: string, limit: number) {
    const params = new URLSearchParams({ q: name, limit: '5' });
    const found = await this.getJson<{ data?: Array<{ id?: number; title?: string }> }>(
      `https://api.deezer.com/search/playlist?${params}`,
    );
    const pl =
      found.data?.find((p) => p.title?.toLowerCase() === name.toLowerCase()) ??
      found.data?.[0];
    if (!pl?.id) return [];
    return this.deezerTracks(`https://api.deezer.com/playlist/${pl.id}/tracks`, limit);
  }

  /** Fresh metadata (and a fresh signed preview URL) for one track. */
  async lookup(source: MusicSource, sourceId: string): Promise<MusicTrackDto> {
    let track: MusicTrackDto | null = null;
    if (source === 'deezer') {
      const json = await this.getJson<DeezerTrack & { error?: unknown }>(
        `https://api.deezer.com/track/${encodeURIComponent(sourceId)}`,
      );
      track = json.error ? null : normalizeDeezerTrack(json);
    } else {
      const json = await this.getJson<{ results?: ItunesTrack[] }>(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(sourceId)}&entity=song`,
      );
      track =
        (json.results ?? [])
          .map(normalizeItunesTrack)
          .find((t) => t?.sourceId === sourceId) ?? null;
    }
    if (!track) throw new NotFoundException('Track not found');
    return track;
  }

  /**
   * "Download": fetch the preview server-side and store it durably.
   * Cloudinary (folder `music`) when configured, else the object bucket /
   * local uploads (dev).
   */
  async importTrack(
    source: MusicSource,
    sourceId: string,
  ): Promise<MusicImportResult> {
    const cacheKey = `${source}:${sourceId}`;
    const cached = this.importCache.get(cacheKey);
    if (cached) return cached;

    const track = await this.lookup(source, sourceId);
    if (!track.previewUrl) {
      throw new BadRequestException('This track has no preview available');
    }
    const { body, contentType } = await this.downloadPreview(track.previewUrl);
    const ext = contentType.includes('mpeg') ? 'mp3' : 'm4a';
    const publicId = `${source}_${sourceId}`;

    let audioUrl: string;
    let storage: MusicImportResult['storage'];
    if (this.cloudinary.isConfigured()) {
      const up = await this.cloudinary.uploadBuffer({
        body,
        filename: `${publicId}.${ext}`,
        contentType,
        folder: 'music',
        publicId,
        resourceType: 'video',
      });
      audioUrl = up.secureUrl;
      storage = 'cloudinary';
    } else {
      const put = await this.storage.putObject({
        key: `music/${publicId}.${ext}`,
        body,
        contentType,
      });
      audioUrl = put.url;
      storage = this.storage.isRemote ? 'bucket' : 'local';
    }

    const result: MusicImportResult = {
      track,
      audioUrl,
      audioTitle: musicLabel(track),
      storage,
    };
    this.importCache.set(cacheKey, result);
    return result;
  }

  private async searchDeezer(q: string, limit: number) {
    const params = new URLSearchParams({ q, limit: String(limit + 5) });
    const json = await this.getJson<{ data?: unknown; error?: unknown }>(
      `https://api.deezer.com/search?${params}`,
    );
    if (json.error) throw new Error('Deezer returned an error payload');
    return normalizeTrackList<DeezerTrack>(
      json.data,
      normalizeDeezerTrack,
      limit,
    );
  }

  private async searchItunes(q: string, limit: number) {
    const params = new URLSearchParams({
      term: q,
      media: 'music',
      entity: 'song',
      limit: String(limit + 5),
    });
    const json = await this.getJson<{ results?: unknown }>(
      `https://itunes.apple.com/search?${params}`,
    );
    return normalizeTrackList<ItunesTrack>(
      json.results,
      normalizeItunesTrack,
      limit,
    );
  }

  private async getJson<T>(url: string): Promise<T> {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
    return (await res.json()) as T;
  }

  private async downloadPreview(
    url: string,
  ): Promise<{ body: Buffer; contentType: string }> {
    if (!isAllowedPreviewHost(url)) {
      throw new BadRequestException('Preview host not allowed');
    }
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      this.log.warn(`Preview download failed: ${errMsg(err)}`);
      throw new BadGatewayException('Could not download the preview');
    }
    if (!res.ok) {
      throw new BadGatewayException(
        `Could not download the preview (HTTP ${res.status})`,
      );
    }
    const contentType = (res.headers.get('content-type') ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!contentType.startsWith('audio/')) {
      throw new BadGatewayException('Preview is not an audio file');
    }
    const declared = Number(res.headers.get('content-length') ?? 0);
    if (declared > MAX_PREVIEW_BYTES) {
      throw new BadGatewayException('Preview is too large');
    }
    const body = Buffer.from(await res.arrayBuffer());
    if (!body.length || body.length > MAX_PREVIEW_BYTES) {
      throw new BadGatewayException('Preview is empty or too large');
    }
    // iTunes serves AAC as audio/x-m4p / audio/x-m4a; normalise for storage.
    const normalized = contentType.includes('mpeg') ? 'audio/mpeg' : 'audio/mp4';
    return { body, contentType: normalized };
  }
}

function errMsg(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
