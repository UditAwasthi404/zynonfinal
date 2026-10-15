import {
  Body,
  Controller,
  Get,
  Param,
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
  SharePostDto,
  ShareStoryDto,
} from './dto/send-message.dto';
import { MessagesService } from './messages.service';

@Controller('messages')
@UseGuards(JwtAuthGuard)
@SkipThrottle()
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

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
  gifs(
    @Query('q') q?: string,
    @Query('kind') kind?: string,
  ) {
    const mode = kind === 'sticker' ? 'sticker' : 'gif';
    return this.messagesService.searchGifs(q ?? '', mode);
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

  @Post()
  send(@CurrentUser() user: AuthUser, @Body() dto: SendMessageDto) {
    return this.messagesService.sendToUsername(
      user.id,
      dto.username,
      dto.text,
    );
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
    });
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
