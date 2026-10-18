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
import { memoryStorage } from 'multer';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { FeedQueryDto } from './dto/feed-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostsService } from './posts.service';
import { PostsUploadService } from './posts-upload.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(
    private readonly postsService: PostsService,
    private readonly postsUploadService: PostsUploadService,
  ) {}

  @Get('posts/feed')
  feed(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    return this.postsService.feed(user.id, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Get('posts/explore')
  explore(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    return this.postsService.explore(user.id, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Get('tags/:name/posts')
  postsByTag(
    @CurrentUser() user: AuthUser,
    @Param('name') name: string,
    @Query() query: FeedQueryDto,
  ) {
    return this.postsService.listByHashtag(user.id, name, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Get('posts/saved')
  saved(@CurrentUser() user: AuthUser) {
    return this.postsService.listSaved(user.id);
  }

  @Get('posts/archived')
  archived(@CurrentUser() user: AuthUser) {
    return this.postsService.listArchived(user.id);
  }

  @Post('posts/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 50 * 1024 * 1024 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.postsUploadService.saveImage(user.id, file);
  }

  @Get('posts/:postId')
  getOne(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.getById(user.id, postId);
  }

  @Post('posts/:postId/save')
  save(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.savePost(user.id, postId);
  }

  @Delete('posts/:postId/save')
  unsave(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.unsavePost(user.id, postId);
  }

  @Post('posts/:postId/archive')
  archive(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.archivePost(user.id, postId);
  }

  @Delete('posts/:postId/archive')
  unarchive(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.unarchivePost(user.id, postId);
  }

  @Post('posts/:postId/like')
  like(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.like(user.id, postId);
  }

  @Delete('posts/:postId/like')
  unlike(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.unlike(user.id, postId);
  }

  @Get('posts/:postId/likes')
  listLikers(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.listLikers(user.id, postId);
  }

  @Get('posts/:postId/comments')
  listComments(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
  ) {
    return this.postsService.listComments(user.id, postId);
  }

  @Post('posts/:postId/comments')
  createComment(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.postsService.createComment(user.id, postId, dto);
  }

  @Delete('posts/:postId/comments/:commentId')
  deleteComment(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
  ) {
    return this.postsService.deleteComment(user.id, postId, commentId);
  }

  @Post('posts')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.postsService.create(user.id, dto);
  }

  @Patch('posts/:postId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(user.id, postId, dto);
  }

  @Get('profiles/:username/posts')
  listByUsername(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.postsService.listByUsername(username, user.id);
  }

  @Delete('posts/:postId')
  remove(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.remove(user.id, postId);
  }
}
