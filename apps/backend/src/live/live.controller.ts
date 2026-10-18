import {
  Body,
  Controller,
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
import { LiveService } from './live.service';

@Controller('live')
@UseGuards(JwtAuthGuard)
export class LiveController {
  constructor(private readonly live: LiveService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.live.listLive(user.id);
  }

  @Post()
  goLive(
    @CurrentUser() user: AuthUser,
    @Body()
    body: { title?: string; isPrivate?: boolean; practice?: boolean },
  ) {
    return this.live.goLive(user.id, body);
  }

  @Post('schedule')
  schedule(
    @CurrentUser() user: AuthUser,
    @Body() body: { title?: string; startsAt?: string },
  ) {
    return this.live.schedule(user.id, body ?? {});
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.live.get(user.id, id);
  }

  @Post(':id/join')
  join(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.live.join(user.id, id);
  }

  @Post(':id/end')
  end(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { recordingUrl?: string },
  ) {
    return this.live.end(user.id, id, body.recordingUrl);
  }

  @Post(':id/comments')
  comment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { text: string },
  ) {
    return this.live.comment(user.id, id, body.text ?? '');
  }

  @Post(':id/clip')
  clip(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.live.clipToReel(user.id, id);
  }
}
