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
import { ChannelsService } from './channels.service';

@Controller('channels')
@UseGuards(JwtAuthGuard)
export class ChannelsController {
  constructor(private readonly channels: ChannelsService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.channels.mine(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string; description?: string },
  ) {
    return this.channels.create(user.id, body.name, body.description);
  }

  @Get('user/:username')
  byOwner(@CurrentUser() user: AuthUser, @Param('username') username: string) {
    return this.channels.byOwner(user.id, username);
  }

  @Post('msg/:messageId/react')
  react(
    @CurrentUser() user: AuthUser,
    @Param('messageId') messageId: string,
    @Body() body: { emoji?: string | null },
  ) {
    return this.channels.react(user.id, messageId, body.emoji ?? null);
  }

  @Delete('msg/:messageId')
  deleteMessage(
    @CurrentUser() user: AuthUser,
    @Param('messageId') messageId: string,
  ) {
    return this.channels.deleteMessage(user.id, messageId);
  }

  @Get(':id')
  detail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.channels.detail(user.id, id);
  }

  @Post(':id/mute')
  mute(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { muted?: boolean },
  ) {
    return this.channels.setMuted(user.id, id, body.muted !== false);
  }

  @Post(':id/join')
  join(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.channels.join(user.id, id);
  }

  @Post(':id/leave')
  leave(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.channels.leave(user.id, id);
  }

  @Post(':id/broadcast')
  broadcast(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { text: string },
  ) {
    return this.channels.broadcast(user.id, id, body.text ?? '');
  }

  @Post(':id/reply')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { text: string },
  ) {
    return this.channels.reply(user.id, id, body.text ?? '');
  }

  @Get(':id/messages')
  messages(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.channels.messages(user.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.channels.delete(user.id, id);
  }
}
