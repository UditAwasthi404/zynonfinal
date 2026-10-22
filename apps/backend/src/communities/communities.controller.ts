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
import { CommunitiesService } from './communities.service';

@Controller('communities')
@UseGuards(JwtAuthGuard)
export class CommunitiesController {
  constructor(private readonly communities: CommunitiesService) {}

  @Get()
  search(@CurrentUser() user: AuthUser, @Query('q') q?: string) {
    return this.communities.search(user.id, q);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.communities.mine(user.id);
  }

  @Get('mine/classmates')
  classmates(@CurrentUser() user: AuthUser, @Query('limit') limit?: string) {
    const n = Number.parseInt(limit ?? '', 10);
    return this.communities.classmates(user.id, Number.isFinite(n) ? n : 20);
  }

  @Get('user/:username')
  ofUser(@Param('username') username: string) {
    return this.communities.ofUser(username);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: { name?: string; city?: string; description?: string },
  ) {
    return this.communities.create(user.id, body ?? {});
  }

  @Delete('posts/:postId')
  deletePost(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.communities.deletePost(user.id, postId);
  }

  @Post('posts/:postId/like')
  like(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.communities.like(user.id, postId, true);
  }

  @Delete('posts/:postId/like')
  unlike(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.communities.like(user.id, postId, false);
  }

  @Get(':slug')
  detail(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.communities.detail(user.id, slug);
  }

  @Delete(':slug')
  remove(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.communities.remove(user.id, slug);
  }

  @Post(':slug/join')
  join(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.communities.join(user.id, slug);
  }

  @Post(':slug/leave')
  leave(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.communities.leave(user.id, slug);
  }

  @Get(':slug/posts')
  posts(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.communities.posts(user.id, slug, cursor);
  }

  @Post(':slug/posts')
  createPost(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
    @Body() body: { text?: string; imageUrl?: string },
  ) {
    return this.communities.createPost(user.id, slug, body ?? {});
  }
}
