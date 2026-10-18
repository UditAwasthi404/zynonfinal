import { Body, Controller, Delete, Get, Put, UseGuards } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FriendMapService } from './friend-map.service';

@Controller('map')
@UseGuards(JwtAuthGuard)
export class FriendMapController {
  constructor(private readonly map: FriendMapService) {}

  @Get('cities')
  cities() {
    return this.map.cities();
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.map.me(user.id);
  }

  @Put('me')
  share(
    @CurrentUser() user: AuthUser,
    @Body() body: { cityKey?: string; audience?: string; hours?: number },
  ) {
    return this.map.share(user.id, body ?? {});
  }

  @Delete('me')
  ghost(@CurrentUser() user: AuthUser) {
    return this.map.ghost(user.id);
  }

  @Get('friends')
  friends(@CurrentUser() user: AuthUser) {
    return this.map.friends(user.id);
  }
}
