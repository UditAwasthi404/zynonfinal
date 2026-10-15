import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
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
    return this.stories.create(user.id, {
      file,
      imageUrl: body.imageUrl,
      mediaType: body.mediaType,
      caption: body.caption,
      closeFriendsOnly: Boolean(body.closeFriendsOnly),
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
