import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { isFeatureEnabled } from '../common/feature-flags/feature-flags';
import { PostsService } from '../posts/posts.service';

/**
 * Z10 moonshot: open ranking API for researchers (opt-in via flag).
 * Returns the same ranked home feed with explicit reasons — no private data.
 */
@Controller('ranking')
@UseGuards(JwtAuthGuard)
export class RankingController {
  constructor(private readonly posts: PostsService) {}

  @Get('explain')
  async explain(
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: string,
  ) {
    if (!isFeatureEnabled('ranked_feed')) {
      return { enabled: false, items: [] };
    }
    const page = await this.posts.feed(user.id, {
      limit: Math.min(20, Number(limit) || 10),
      mode: 'FOLLOWING',
    });
    return {
      enabled: true,
      generatedAt: new Date().toISOString(),
      mode: page.mode,
      items: page.items.map((p: { id: string; rankReason?: string; fromFavorite?: boolean; author?: { username: string } }) => ({
        postId: p.id,
        author: p.author?.username,
        reason: p.rankReason ?? null,
        fromFavorite: Boolean(p.fromFavorite),
      })),
    };
  }
}
