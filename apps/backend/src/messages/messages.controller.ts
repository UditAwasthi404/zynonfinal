import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SkipThrottle } from '../common/throttle';
import { memoryStorage } from 'multer';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CreateGroupDto,
  MessagesQueryDto,
  SendInConversationDto,
  SendMessageDto,
  SendSnapDto,
  SharePostDto,
  ShareStoryDto,
} from './dto/send-message.dto';
import {
  DisappearDto,
  EditMessageDto,
  EncryptedBackupDto,
  ForwardDto,
  GroupMembersDto,
  GroupRenameDto,
  GroupRoleDto,
  LinkedDeviceDto,
  PresenceQueryDto,
  CallSignalDto,
  ReactDto,
  StartCallDto,
  ThemeDto,
  ThreadPrefsDto,
  TypingDto,
  VanishDto,
} from './dto/message-features.dto';
import { MessagesFeaturesService } from './messages-features.service';
import { MessagesService } from './messages.service';

@Controller('messages')
@UseGuards(JwtAuthGuard)
@SkipThrottle()
export class MessagesController {
  constructor(
    private readonly messagesService: MessagesService,
    private readonly features: MessagesFeaturesService,
  ) {}

  @Get('inbox')
  inbox(@CurrentUser() user: AuthUser) {
    return this.messagesService.listInbox(user.id);
  }

  @Get('requests')
  requests(@CurrentUser() user: AuthUser) {
    return this.messagesService.listRequests(user.id);
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.messagesService.unreadConversationCount(user.id);
  }

  @Get('gifs')
  gifs(@Query('q') q?: string, @Query('kind') kind?: string) {
    const mode = kind === 'sticker' ? 'sticker' : 'gif';
    return this.messagesService.searchGifs(q ?? '', mode);
  }

  @Get('presence')
  presence(@CurrentUser() user: AuthUser, @Query() query: PresenceQueryDto) {
    return this.features.getPresence(user.id, query.userIds ?? []);
  }

  @Post('presence/heartbeat')
  heartbeat(@CurrentUser() user: AuthUser) {
    return this.features.presenceHeartbeat(user.id);
  }

  @Post('presence/offline')
  offline(@CurrentUser() user: AuthUser) {
    return this.features.presenceOffline(user.id);
  }

  @Get('devices')
  devices(@CurrentUser() user: AuthUser) {
    return this.features.listLinkedDevices(user.id);
  }

  @Post('devices')
  registerDevice(@CurrentUser() user: AuthUser, @Body() dto: LinkedDeviceDto) {
    return this.features.registerLinkedDevice(user.id, dto);
  }

  @Delete('devices/:deviceId')
  revokeDevice(
    @CurrentUser() user: AuthUser,
    @Param('deviceId') deviceId: string,
  ) {
    return this.features.revokeLinkedDevice(user.id, deviceId);
  }

  @Get('backup')
  backup(@CurrentUser() user: AuthUser) {
    return this.features.getEncryptedBackup(user.id);
  }

  @Post('backup')
  saveBackup(@CurrentUser() user: AuthUser, @Body() dto: EncryptedBackupDto) {
    return this.features.upsertEncryptedBackup(user.id, dto);
  }

  @Post('groups')
  createGroup(@CurrentUser() user: AuthUser, @Body() dto: CreateGroupDto) {
    return this.messagesService.createGroup(user.id, dto.title, dto.usernames);
  }

  @Post('share-post')
  sharePost(@CurrentUser() user: AuthUser, @Body() dto: SharePostDto) {
    return this.messagesService.sharePost(user.id, dto);
  }

  @Post('share-story')
  shareStory(@CurrentUser() user: AuthUser, @Body() dto: ShareStoryDto) {
    return this.messagesService.shareStory(user.id, dto);
  }

  @Post('forward')
  forward(@CurrentUser() user: AuthUser, @Body() dto: ForwardDto) {
    return this.messagesService.forwardMessages(user.id, dto);
  }

  @Post('snaps/media')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 12 * 1024 * 1024 },
    }),
  )
  uploadSnapMedia(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.messagesService.uploadSnapMedia(user.id, file);
  }

  @Post('snaps')
  sendSnap(@CurrentUser() user: AuthUser, @Body() dto: SendSnapDto) {
    return this.messagesService.sendSnap(user.id, dto);
  }

  @Post('msg/:messageId/snap/open')
  openSnap(
    @CurrentUser() user: AuthUser,
    @Param('messageId') messageId: string,
  ) {
    return this.messagesService.openSnap(user.id, messageId);
  }

  @Post()
  send(@CurrentUser() user: AuthUser, @Body() dto: SendMessageDto) {
    return this.messagesService.sendToUsername(user.id, dto.username, dto.text);
  }

  @Post('msg/:messageId/react')
  react(
    @CurrentUser() user: AuthUser,
    @Param('messageId') messageId: string,
    @Body() dto: ReactDto,
  ) {
    return this.features.react(user.id, messageId, dto.emoji);
  }

  @Delete('msg/:messageId')
  unsend(
    @CurrentUser() user: AuthUser,
    @Param('messageId') messageId: string,
  ) {
    return this.features.unsend(user.id, messageId);
  }

  @Patch('msg/:messageId')
  edit(
    @CurrentUser() user: AuthUser,
    @Param('messageId') messageId: string,
    @Body() dto: EditMessageDto,
  ) {
    return this.features.editMessage(user.id, messageId, dto.text);
  }

  @Post(':conversationId/media')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 12 * 1024 * 1024 },
    }),
  )
  uploadMedia(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.messagesService.uploadMedia(user.id, conversationId, file);
  }

  @Get(':conversationId')
  thread(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Query() query: MessagesQueryDto,
  ) {
    return this.messagesService.getThread(user.id, conversationId, {
      cursor: query.cursor,
      markRead: query.markRead,
    });
  }

  @Post(':conversationId')
  sendIn(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: SendInConversationDto,
  ) {
    return this.messagesService.sendInConversation(user.id, conversationId, {
      type: dto.type,
      text: dto.text ?? dto.caption,
      mediaUrl: dto.mediaUrl,
      durationMs: dto.durationMs,
      sharedPostId: dto.sharedPostId,
      sharedStoryId: dto.sharedStoryId,
      clientId: dto.clientId,
      replyToId: dto.replyToId,
      vanishMode: dto.vanishMode,
    });
  }

  @Post(':conversationId/delivered')
  delivered(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.features.markDelivered(user.id, conversationId);
  }

  @Patch(':conversationId/prefs')
  prefs(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: ThreadPrefsDto,
  ) {
    return this.features.updateThreadPrefs(user.id, conversationId, dto);
  }

  @Post(':conversationId/disappear')
  disappear(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: DisappearDto,
  ) {
    return this.features.setDisappear(
      user.id,
      conversationId,
      dto.disappearAfterSec,
    );
  }

  @Post(':conversationId/vanish')
  vanish(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: VanishDto,
  ) {
    return this.features.setVanish(user.id, conversationId, dto.on);
  }

  @Post(':conversationId/theme')
  theme(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: ThemeDto,
  ) {
    return this.features.setTheme(user.id, conversationId, dto.theme ?? null);
  }

  @Get(':conversationId/streak')
  streak(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.messagesService.getStreak(user.id, conversationId);
  }

  @Get(':conversationId/security-code')
  securityCode(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.features.securityCode(user.id, conversationId);
  }

  @Post(':conversationId/members')
  addMembers(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: GroupMembersDto,
  ) {
    return this.features.groupAddMembers(user.id, conversationId, dto.usernames);
  }

  @Delete(':conversationId/members/:username')
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Param('username') username: string,
  ) {
    return this.features.groupRemoveMember(user.id, conversationId, username);
  }

  @Post(':conversationId/members/role')
  setRole(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: GroupRoleDto,
  ) {
    return this.features.groupSetRole(
      user.id,
      conversationId,
      dto.username,
      dto.role,
    );
  }

  @Post(':conversationId/leave')
  leave(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.features.groupLeave(user.id, conversationId);
  }

  @Patch(':conversationId/title')
  rename(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: GroupRenameDto,
  ) {
    return this.features.groupRename(user.id, conversationId, dto.title);
  }

  @Post(':conversationId/calls')
  startCall(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: StartCallDto,
  ) {
    return this.features.startCall(user.id, conversationId, dto.kind);
  }

  @Post(':conversationId/calls/:callId/answer')
  answerCall(
    @CurrentUser() user: AuthUser,
    @Param('callId') callId: string,
  ) {
    return this.features.answerCall(user.id, callId);
  }

  @Post(':conversationId/calls/:callId/decline')
  declineCall(
    @CurrentUser() user: AuthUser,
    @Param('callId') callId: string,
  ) {
    return this.features.declineCall(user.id, callId);
  }

  @Post(':conversationId/calls/:callId/end')
  endCall(
    @CurrentUser() user: AuthUser,
    @Param('callId') callId: string,
  ) {
    return this.features.endCall(user.id, callId);
  }

  @Post(':conversationId/calls/:callId/signal')
  signalCall(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Param('callId') callId: string,
    @Body() dto: CallSignalDto,
  ) {
    return this.features.relayCallSignal(
      user.id,
      conversationId,
      callId,
      { ...dto.signal } as Record<string, unknown>,
    );
  }

  @Post(':conversationId/typing')
  typing(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: TypingDto,
  ) {
    return this.features.sendTyping(user.id, conversationId, dto.typing);
  }

  @Post(':conversationId/e2e-keys')
  saveE2eKeys(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
    @Body() body: { wraps?: Record<string, string> },
  ) {
    return this.messagesService.saveE2eKeyWraps(
      user.id,
      conversationId,
      body.wraps ?? {},
    );
  }

  @Post(':conversationId/accept')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.messagesService.acceptRequest(user.id, conversationId);
  }

  @Post(':conversationId/decline')
  decline(
    @CurrentUser() user: AuthUser,
    @Param('conversationId') conversationId: string,
  ) {
    return this.messagesService.declineRequest(user.id, conversationId);
  }
}
