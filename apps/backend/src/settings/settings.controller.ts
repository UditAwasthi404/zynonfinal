import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  UpdateSettingsDto,
  MuteUserDto,
  UsernameBodyDto,
  UsagePingDto,
} from './dto/update-settings.dto';
import { SettingsService } from './settings.service';

@Controller('settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.settingsService.getSettings(user.id);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateSettingsDto) {
    return this.settingsService.updateSettings(user.id, dto);
  }

  @Post('usage/ping')
  usagePing(@CurrentUser() user: AuthUser, @Body() dto: UsagePingDto) {
    return this.settingsService.pingUsage(user.id, dto.seconds);
  }

  @Get('usage')
  usage(@CurrentUser() user: AuthUser, @Query('days') days?: string) {
    return this.settingsService.usageSummary(user.id, Number(days) || 7);
  }

  @Get('follow-requests')
  followRequests(@CurrentUser() user: AuthUser) {
    return this.settingsService.listFollowRequests(user.id);
  }

  @Post('follow-requests/:requestId/accept')
  acceptRequest(
    @CurrentUser() user: AuthUser,
    @Param('requestId') requestId: string,
  ) {
    return this.settingsService.acceptFollowRequest(user.id, requestId);
  }

  @Post('follow-requests/:requestId/decline')
  declineRequest(
    @CurrentUser() user: AuthUser,
    @Param('requestId') requestId: string,
  ) {
    return this.settingsService.declineFollowRequest(user.id, requestId);
  }

  @Get('blocked')
  blocked(@CurrentUser() user: AuthUser) {
    return this.settingsService.listBlocked(user.id);
  }

  @Post('blocked')
  block(@CurrentUser() user: AuthUser, @Body() body: UsernameBodyDto) {
    return this.settingsService.blockUser(user.id, body.username);
  }

  @Delete('blocked/:username')
  unblock(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.settingsService.unblockUser(user.id, username);
  }

  @Get('restricted')
  restricted(@CurrentUser() user: AuthUser) {
    return this.settingsService.listRestricted(user.id);
  }

  @Post('restricted')
  restrict(@CurrentUser() user: AuthUser, @Body() body: UsernameBodyDto) {
    return this.settingsService.restrictUser(user.id, body.username);
  }

  @Delete('restricted/:username')
  unrestrict(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.settingsService.unrestrictUser(user.id, username);
  }

  @Get('muted')
  muted(@CurrentUser() user: AuthUser) {
    return this.settingsService.listMuted(user.id);
  }

  @Post('muted')
  mute(@CurrentUser() user: AuthUser, @Body() body: MuteUserDto) {
    return this.settingsService.muteUser(user.id, body.username, {
      mutePosts: body.mutePosts,
      muteStories: body.muteStories,
    });
  }

  @Delete('muted/:username')
  unmute(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.settingsService.unmuteUser(user.id, username);
  }

  @Get('close-friend-lists')
  closeFriendLists(@CurrentUser() user: AuthUser) {
    return this.settingsService.listCloseFriendLists(user.id);
  }

  @Post('close-friend-lists')
  createCloseFriendList(
    @CurrentUser() user: AuthUser,
    @Body() body: { name: string },
  ) {
    return this.settingsService.createCloseFriendList(user.id, body.name);
  }

  @Delete('close-friend-lists/:listId')
  deleteCloseFriendList(
    @CurrentUser() user: AuthUser,
    @Param('listId') listId: string,
  ) {
    return this.settingsService.deleteCloseFriendList(user.id, listId);
  }

  @Get('close-friends')
  closeFriends(
    @CurrentUser() user: AuthUser,
    @Query('listId') listId?: string,
  ) {
    return this.settingsService.listCloseFriends(user.id, listId);
  }

  @Post('close-friends')
  addCloseFriend(
    @CurrentUser() user: AuthUser,
    @Body() body: UsernameBodyDto & { listId?: string },
  ) {
    return this.settingsService.addCloseFriend(
      user.id,
      body.username,
      body.listId,
    );
  }

  @Delete('close-friends/:username')
  removeCloseFriend(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
    @Query('listId') listId?: string,
  ) {
    return this.settingsService.removeCloseFriend(user.id, username, listId);
  }

  @Get('favorites')
  favorites(@CurrentUser() user: AuthUser) {
    return this.settingsService.listFavorites(user.id);
  }

  @Post('favorites')
  addFavorite(
    @CurrentUser() user: AuthUser,
    @Body() body: UsernameBodyDto,
  ) {
    return this.settingsService.addFavorite(user.id, body.username);
  }

  @Delete('favorites/:username')
  removeFavorite(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.settingsService.removeFavorite(user.id, username);
  }
}
