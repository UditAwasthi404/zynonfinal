import {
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
} from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ProfilesService } from './profiles.service.js';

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
