import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ImportMusicDto } from './dto/import-music.dto';
import { parseMusicId } from './music.normalize';
import { MusicService } from './music.service';

@Controller('music')
@UseGuards(JwtAuthGuard)
export class MusicController {
  constructor(private readonly music: MusicService) {}

  /** Deezer search (iTunes fallback) · normalized tracks with 30s previews. */
  @Get('search')
  search(
    @Query('q') q = '',
    @Query('limit') limitRaw?: string,
  ) {
    if (typeof q !== 'string' || q.length > 200) {
      throw new BadRequestException('Invalid query');
    }
    const limit = Math.min(Math.max(Number(limitRaw) || 12, 1), 25);
    return this.music.search(q, limit);
  }

  /** Pre-search suggestions for the picker (Trending, Popular in India). */
  @Get('suggestions')
  suggestions(@Query('limit') limitRaw?: string) {
    const limit = Math.min(Math.max(Number(limitRaw) || 15, 1), 25);
    return this.music.suggestions(limit);
  }

  /** Copy a track's preview into our storage; returns a durable audioUrl. */
  @Post('import')
  @HttpCode(200)
  import(@Body() dto: ImportMusicDto) {
    const parsed = parseMusicId(dto.id, dto.source);
    if (!parsed || parsed.source !== dto.source) {
      throw new BadRequestException('Invalid track id');
    }
    return this.music.importTrack(parsed.source, parsed.sourceId);
  }
}
