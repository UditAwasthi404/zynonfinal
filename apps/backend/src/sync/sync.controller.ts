import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SyncService } from './sync.service';

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /**
   * Delta sync — server timestamps only.
   * Clients pass the last `serverTime` they observed.
   */
  @Get('changes')
  changes(@CurrentUser() user: AuthUser, @Query('since') since: string) {
    return this.sync.changesSince(user.id, since);
  }
}
