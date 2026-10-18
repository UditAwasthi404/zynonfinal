import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type MusicTrackDto = {
  id: string;
  /** Spotify track id (also mirrored as videoId for existing clients). */
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string | null;
  /** Spotify track page */
  url: string;
  /** Official ~30s MP3 preview (null if Spotify has none). */
  previewUrl: string | null;
};

type SpotifyToken = {
  access_token: string;
  token_type: string;
  expires_in: number;
};

type SpotifySearchTrack = {
  id: string;
  name: string;
  preview_url: string | null;
  external_urls?: { spotify?: string };
  artists?: { name: string }[];
  album?: { images?: { url: string }[] };
};

@Injectable()
export class MusicService {
  private readonly log = new Logger(MusicService.name);
  private cachedToken: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  private credentials() {
    const id = this.config.get<string>('SPOTIFY_CLIENT_ID')?.trim();
    const secret = this.config.get<string>('SPOTIFY_CLIENT_SECRET')?.trim();
    if (!id || !secret) return null;
    return { id, secret };
  }

  private async getAccessToken(): Promise<string> {
    const creds = this.credentials();
    if (!creds) {
      throw new ServiceUnavailableException(
        'Music search is not configured (set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET)',
      );
    }

    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt - 30_000) {
      return this.cachedToken.value;
    }

    const basic = Buffer.from(`${creds.id}:${creds.secret}`).toString('base64');
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      this.log.warn(`Spotify token failed: ${res.status} ${body.slice(0, 200)}`);
      throw new ServiceUnavailableException('Spotify auth failed');
    }

    const data = (await res.json()) as SpotifyToken;
    this.cachedToken = {
      value: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
    return data.access_token;
  }

  async search(query: string, limit = 12): Promise<MusicTrackDto[]> {
    const q = query.trim();
    if (!q) return [];

    const token = await this.getAccessToken();
    const max = Math.min(Math.max(limit, 1), 20);
    const params = new URLSearchParams({
      q,
      type: 'track',
      limit: String(max),
      market: 'US',
    });

    try {
      const res = await fetch(
        `https://api.spotify.com/v1/search?${params}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        this.log.warn(`Spotify search failed: ${res.status} ${body.slice(0, 200)}`);
        throw new ServiceUnavailableException('Music search failed');
      }

      const json = (await res.json()) as {
        tracks?: { items?: SpotifySearchTrack[] };
      };

      return (json.tracks?.items ?? [])
        .map((t) => {
          if (!t?.id || !t.name) return null;
          const artist =
            t.artists?.map((a) => a.name).filter(Boolean).join(', ') ||
            'Unknown artist';
          const thumb = t.album?.images?.[0]?.url ?? null;
          return {
            id: t.id,
            videoId: t.id,
            title: t.name,
            artist,
            thumbnailUrl: thumb,
            url: t.external_urls?.spotify ?? `https://open.spotify.com/track/${t.id}`,
            previewUrl: t.preview_url,
          } satisfies MusicTrackDto;
        })
        .filter((t): t is MusicTrackDto => t != null);
    } catch (err) {
      if (err instanceof ServiceUnavailableException) throw err;
      this.log.warn(
        `Spotify search error: ${err instanceof Error ? err.message : err}`,
      );
      throw new ServiceUnavailableException('Music search failed');
    }
  }
}
