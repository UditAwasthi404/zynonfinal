import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FriendshipService } from './friendship.service';

@Controller('friendship')
@UseGuards(JwtAuthGuard)
export class FriendshipController {
  constructor(private readonly friendship: FriendshipService) {}

  @Get(':username')
  get(@CurrentUser() user: AuthUser, @Param('username') username: string) {
    return this.friendship.get(user.id, username);
  }
}
