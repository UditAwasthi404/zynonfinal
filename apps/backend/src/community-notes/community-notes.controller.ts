import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CommunityNotesService } from './community-notes.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class CommunityNotesController {
  constructor(private readonly notes: CommunityNotesService) {}

  @Get('posts/:postId/community-notes')
  list(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.notes.list(user.id, postId);
  }

  @Post('posts/:postId/community-notes')
  create(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() body: { text?: unknown; sourceUrl?: unknown },
  ) {
    return this.notes.create(user.id, postId, body);
  }

  @Post('community-notes/:id/rate')
  rate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { helpful?: unknown },
  ) {
    return this.notes.rate(user.id, id, body?.helpful === undefined ? null : body.helpful);
  }

  @Delete('community-notes/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.remove(user.id, id);
  }
}
