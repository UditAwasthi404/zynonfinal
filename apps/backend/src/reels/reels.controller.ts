import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ReelsService } from './reels.service';

@Controller('reels')
@UseGuards(JwtAuthGuard)
export class ReelsController {
  constructor(private readonly reels: ReelsService) {}

  @Get('foryou')
  forYou(
    @CurrentUser() user: AuthUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reels.forYou(user.id, {
      cursor,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('following')
  following(
    @CurrentUser() user: AuthUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reels.following(user.id, {
      cursor,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.reels.history(user.id);
  }

  @Delete('history')
  clearHistory(@CurrentUser() user: AuthUser) {
    return this.reels.clearHistory(user.id);
  }

  @Get('audio')
  audio(@CurrentUser() user: AuthUser, @Query('title') title?: string) {
    return this.reels.audioPage(user.id, title ?? '');
  }

  @Get('user/:username')
  byUser(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.reels.byUsername(username, user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      imageUrl: string;
      caption?: string;
      audioTitle?: string;
      audioUrl?: string;
      remixOfId?: string;
      alsoOnFeed?: boolean;
      aspectRatio?: number;
    },
  ) {
    return this.reels.create(user.id, {
      ...body,
      aspectRatio:
        typeof body.aspectRatio === 'number' ? body.aspectRatio : undefined,
    });
  }

  @Post(':id/watch')
  watch(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { durationMs?: number },
  ) {
    return this.reels.recordWatch(user.id, id, body.durationMs);
  }

  @Post(':id/remix')
  remix(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { imageUrl: string; caption?: string },
  ) {
    return this.reels.remix(user.id, id, body.imageUrl, body.caption);
  }
}
