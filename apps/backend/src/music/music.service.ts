import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { youtube, type youtube_v3 } from '@googleapis/youtube';

export type MusicTrackDto = {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  thumbnailUrl: string | null;
  /** YouTube watch URL — stored as audioUrl on posts/stories/notes. */
  url: string;
};

@Injectable()
export class MusicService {
  private readonly log = new Logger(MusicService.name);
  private client: youtube_v3.Youtube | null = null;

  constructor(private readonly config: ConfigService) {}

  private getClient() {
    const key = this.config.get<string>('YOUTUBE_API_KEY')?.trim();
    if (!key) return null;
    if (!this.client) {
      this.client = youtube({ version: 'v3', auth: key });
    }
    return this.client;
  }

  /**
   * Search YouTube Music-category videos (Data API v3), same approach as
   * local Working_with_youtube_api helper.
   */
  async search(query: string, limit = 12): Promise<MusicTrackDto[]> {
    const q = query.trim();
    if (!q) return [];

    const yt = this.getClient();
    if (!yt) {
      throw new ServiceUnavailableException(
        'Music search is not configured (set YOUTUBE_API_KEY)',
      );
    }

    const maxResults = Math.min(Math.max(limit, 1), 20);

    try {
      let res = await yt.search.list({
        part: ['snippet'],
        q,
        maxResults,
        type: ['video'],
        videoCategoryId: '10',
      });

      if (!res.data.items?.length) {
        res = await yt.search.list({
          part: ['snippet'],
          q: `${q} music`,
          maxResults,
          type: ['video'],
        });
      }

      return (res.data.items ?? [])
        .map((item) => {
          const videoId = item.id?.videoId;
          const sn = item.snippet;
          if (!videoId || !sn?.title) return null;
          const thumb =
            sn.thumbnails?.medium?.url ||
            sn.thumbnails?.default?.url ||
            null;
          return {
            id: videoId,
            videoId,
            title: sn.title,
            artist: sn.channelTitle || 'YouTube',
            thumbnailUrl: thumb,
            url: `https://www.youtube.com/watch?v=${videoId}`,
          } satisfies MusicTrackDto;
        })
        .filter((t): t is MusicTrackDto => t != null);
    } catch (err) {
      this.log.warn(
        `YouTube search failed: ${err instanceof Error ? err.message : err}`,
      );
      throw new ServiceUnavailableException('Music search failed');
    }
  }
}
