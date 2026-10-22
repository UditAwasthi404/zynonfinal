import {
  BadRequestException,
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
import { ProfilesService } from './profiles.service';

@Controller('profiles')
@UseGuards(JwtAuthGuard)
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get('search')
  search(@CurrentUser() user: AuthUser, @Query('q') q?: string) {
    return this.profilesService.search(user.id, q ?? '');
  }

  @Get('suggestions')
  suggestions(@CurrentUser() user: AuthUser) {
    return this.profilesService.suggestions(user.id);
  }

  @Post('me/invited-by')
  invitedBy(
    @CurrentUser() user: AuthUser,
    @Body() body: { username?: string },
  ) {
    const username = String(body?.username ?? '').replace(/^@/, '').trim();
    if (!/^[a-zA-Z0-9._]{1,30}$/.test(username)) {
      throw new BadRequestException('Invalid username');
    }
    return this.profilesService.setInvitedBy(user.id, username);
  }

  @Get(':username')
  getProfile(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.profilesService.getByUsername(username, user.id);
  }

  @Post(':username/follow')
  follow(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.profilesService.follow(user.id, username);
  }

  @Delete(':username/follow')
  unfollow(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.profilesService.unfollow(user.id, username);
  }

  @Get(':username/followers')
  followers(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.profilesService.listFollowers(username, user.id);
  }

  @Get(':username/following')
  following(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.profilesService.listFollowing(username, user.id);
  }
}
