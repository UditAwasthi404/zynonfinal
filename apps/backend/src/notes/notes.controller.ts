import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { NotesService } from './notes.service';

@Controller('notes')
@UseGuards(JwtAuthGuard)
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get('tray')
  tray(@CurrentUser() user: AuthUser) {
    return this.notes.tray(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body()
    body: { text: string; audioTitle?: string; audioUrl?: string },
  ) {
    return this.notes.create(user.id, body.text ?? '', {
      audioTitle: body.audioTitle,
      audioUrl: body.audioUrl,
    });
  }

  @Post('mute')
  mute(@CurrentUser() user: AuthUser, @Body() body: { username: string }) {
    return this.notes.mute(user.id, body.username);
  }

  @Delete('mute/:username')
  unmute(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.notes.unmute(user.id, username);
  }

  @Post(':id/like')
  like(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.like(user.id, id);
  }

  @Delete(':id/like')
  unlike(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.unlike(user.id, id);
  }

  @Get(':id/likes')
  likers(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.listLikers(user.id, id);
  }

  @Post(':id/reply')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { text: string },
  ) {
    return this.notes.reply(user.id, id, body.text ?? '');
  }

  @Get(':id/replies')
  replies(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.listReplies(user.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notes.delete(user.id, id);
  }
}
