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
import { BlendsService } from './blends.service';

@Controller('blends')
@UseGuards(JwtAuthGuard)
export class BlendsController {
  constructor(private readonly blends: BlendsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.blends.list(user.id);
  }

  @Get('candidates')
  candidates(@CurrentUser() user: AuthUser) {
    return this.blends.candidates(user.id);
  }

  @Post()
  invite(@CurrentUser() user: AuthUser, @Body() body: { username?: string }) {
    return this.blends.invite(user.id, String(body?.username ?? ''));
  }

  @Post(':id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.blends.accept(user.id, id);
  }

  @Post(':id/decline')
  decline(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.blends.decline(user.id, id);
  }

  @Delete(':id')
  leave(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.blends.leave(user.id, id);
  }

  @Get(':id')
  feed(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('kind') kind?: string,
  ) {
    return this.blends.feed(user.id, id, kind === 'reels' ? 'reels' : 'all');
  }
}
