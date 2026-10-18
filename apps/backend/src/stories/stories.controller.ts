import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateStoryDto } from './dto/create-story.dto';
import { PollVoteDto } from './dto/poll-vote.dto';
import { ReplyStoryDto, ReshareStoryDto } from './dto/reply-story.dto';
import { StoriesService } from './stories.service';

@Controller('stories')
@UseGuards(JwtAuthGuard)
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Get('tray')
  tray(@CurrentUser() user: AuthUser) {
    return this.stories.tray(user.id);
  }

  @Get('add-yours/:rootId')
  addYoursChain(
    @CurrentUser() user: AuthUser,
    @Param('rootId') rootId: string,
  ) {
    return this.stories.addYoursChain(user.id, rootId);
  }

  @Get('highlights')
  myHighlights(@CurrentUser() user: AuthUser) {
    return this.stories.listHighlights(user.id);
  }

  @Get('user/:username/highlights')
  async userHighlights(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    const target = await this.stories.resolveUserId(username);
    return this.stories.listHighlights(user.id, target);
  }

  @Get('highlights/:highlightId')
  getHighlight(
    @CurrentUser() user: AuthUser,
    @Param('highlightId') highlightId: string,
  ) {
    return this.stories.getHighlight(user.id, highlightId);
  }

  @Post('highlights')
  createHighlight(
    @CurrentUser() user: AuthUser,
    @Body() body: { title: string },
  ) {
    return this.stories.createHighlight(user.id, body.title);
  }

  @Post('highlights/:highlightId/items')
  addHighlightItem(
    @CurrentUser() user: AuthUser,
    @Param('highlightId') highlightId: string,
    @Body() body: { storyId: string },
  ) {
    return this.stories.addStoryToHighlight(
      user.id,
      highlightId,
      body.storyId,
    );
  }

  @Delete('highlights/:highlightId')
  deleteHighlight(
    @CurrentUser() user: AuthUser,
    @Param('highlightId') highlightId: string,
  ) {
    return this.stories.deleteHighlight(user.id, highlightId);
  }

  /** Multipart (S3/local fallback) or JSON `{ imageUrl }` after Cloudinary direct upload */
  @Post()
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  create(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: CreateStoryDto,
  ) {
    let stickers = body.stickers;
    if (typeof stickers === 'string') {
      try {
        stickers = JSON.parse(stickers) as unknown[];
      } catch {
        stickers = [];
      }
    }
    return this.stories.create(user.id, {
      file,
      imageUrl: body.imageUrl,
      mediaType: body.mediaType,
      caption: body.caption,
      closeFriendsOnly: Boolean(body.closeFriendsOnly),
      closeFriendsListId: body.closeFriendsListId,
      ttlHours: body.ttlHours,
      stickers,
      audioTitle: body.audioTitle,
      audioUrl: body.audioUrl,
    });
  }

  @Post(':id/view')
  view(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.stories.markViewed(user.id, id);
  }

  @Post(':id/reply')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: ReplyStoryDto,
  ) {
    return this.stories.reply(user.id, id, body.text);
  }

  @Post(':id/reshare')
  reshare(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: ReshareStoryDto,
  ) {
    return this.stories.reshare(user.id, id, {
      caption: body.caption,
      closeFriendsOnly: body.closeFriendsOnly,
    });
  }

  @Get(':id/poll')
  pollResults(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('sticker', ParseIntPipe) sticker: number,
  ) {
    return this.stories.pollResults(user.id, id, sticker);
  }

  @Post(':id/poll')
  votePoll(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: PollVoteDto,
  ) {
    return this.stories.votePoll(user.id, id, body.stickerIndex, body.option);
  }

  @Get(':id/viewers')
  viewers(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.stories.listViewers(user.id, id);
  }

  @Post(':id/like')
  like(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.stories.like(user.id, id);
  }

  @Delete(':id/like')
  unlike(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.stories.unlike(user.id, id);
  }

  @Get(':id/likes')
  likers(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.stories.listLikers(user.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.stories.remove(user.id, id);
  }
}
