import { PostsPollsService } from './posts-polls.service';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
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
import {
  CreateCollectionDto,
  MoveSavedDto,
  RenameCollectionDto,
  SavePostDto,
} from './dto/collection.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { FeedQueryDto } from './dto/feed-query.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { UpsertDraftDto } from './dto/upsert-draft.dto';
import { PostsLibraryService } from './posts-library.service';
import { PostsService } from './posts.service';
import { PostsUploadService } from './posts-upload.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(
    private readonly postsService: PostsService,
    private readonly postsUploadService: PostsUploadService,
    private readonly library: PostsLibraryService,
    private readonly polls: PostsPollsService,
  ) {}

  @Get('posts/feed')
  feed(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    return this.postsService.feed(user.id, {
      cursor: query.cursor,
      limit: query.limit,
      mode: query.mode,
    });
  }

  @Post('posts/feed/feedback')
  feedFeedback(
    @CurrentUser() user: AuthUser,
    @Body() body: import('./dto/feed-feedback.dto').FeedFeedbackDto,
  ) {
    return this.postsService.submitFeedFeedback(user.id, body);
  }

  @Post('posts/bulk-archive')
  bulkArchive(
    @CurrentUser() user: AuthUser,
    @Body() body: { postIds: string[] },
  ) {
    return this.postsService.bulkArchive(user.id, body.postIds ?? []);
  }

  @Get('posts/explore')
  explore(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto) {
    return this.postsService.explore(user.id, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Get('search/tags')
  searchTags(@Query('q') q?: string) {
    return this.postsService.searchHashtags(q ?? '');
  }

  @Get('search/posts')
  searchPosts(@CurrentUser() user: AuthUser, @Query('q') q?: string) {
    return this.postsService.searchPosts(user.id, q ?? '');
  }

  @Get('tags/following')
  followedTags(@CurrentUser() user: AuthUser) {
    return this.postsService.listFollowedHashtags(user.id);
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

  @Get('tags/:name/following')
  tagFollowing(
    @CurrentUser() user: AuthUser,
    @Param('name') name: string,
  ) {
    return this.postsService.hashtagFollowState(user.id, name);
  }

  @Post('tags/:name/follow')
  followTag(@CurrentUser() user: AuthUser, @Param('name') name: string) {
    return this.postsService.followHashtag(user.id, name);
  }

  @Delete('tags/:name/follow')
  unfollowTag(@CurrentUser() user: AuthUser, @Param('name') name: string) {
    return this.postsService.unfollowHashtag(user.id, name);
  }

  @Get('places/:name/posts')
  postsByPlace(
    @CurrentUser() user: AuthUser,
    @Param('name') name: string,
    @Query() query: FeedQueryDto,
  ) {
    return this.postsService.listByLocation(user.id, name, {
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  @Get('posts/saved')
  saved(
    @CurrentUser() user: AuthUser,
    @Query('collectionId') collectionId?: string,
  ) {
    return this.postsService.listSaved(user.id, {
      collectionId:
        collectionId === undefined
          ? undefined
          : collectionId === '' || collectionId === 'all'
            ? null
            : collectionId,
    });
  }

  @Get('posts/archived')
  archived(@CurrentUser() user: AuthUser) {
    return this.postsService.listArchived(user.id);
  }

  @Get('posts/draft')
  getDraft(@CurrentUser() user: AuthUser) {
    return this.library.getDraft(user.id);
  }

  @Put('posts/draft')
  upsertDraft(@CurrentUser() user: AuthUser, @Body() dto: UpsertDraftDto) {
    return this.library.upsertDraft(user.id, dto);
  }

  @Delete('posts/draft')
  clearDraft(@CurrentUser() user: AuthUser) {
    return this.library.clearDraft(user.id);
  }

  @Get('posts/collections')
  listCollections(@CurrentUser() user: AuthUser) {
    return this.library.listCollections(user.id);
  }

  @Post('posts/collections')
  createCollection(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCollectionDto,
  ) {
    return this.library.createCollection(user.id, dto);
  }

  @Patch('posts/collections/:collectionId')
  renameCollection(
    @CurrentUser() user: AuthUser,
    @Param('collectionId') collectionId: string,
    @Body() dto: RenameCollectionDto,
  ) {
    return this.library.renameCollection(user.id, collectionId, dto);
  }

  @Delete('posts/collections/:collectionId')
  deleteCollection(
    @CurrentUser() user: AuthUser,
    @Param('collectionId') collectionId: string,
  ) {
    return this.library.deleteCollection(user.id, collectionId);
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

  @Get('posts/collab-invites')
  collabInvites(@CurrentUser() user: AuthUser) {
    return this.postsService.listCollabInvites(user.id);
  }

  @Get('posts/:postId')
  getOne(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.getById(user.id, postId);
  }

  @Post('posts/:postId/save')
  save(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() dto: SavePostDto,
  ) {
    return this.postsService.savePost(user.id, postId, dto.collectionId);
  }

  @Patch('posts/:postId/save')
  moveSaved(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() dto: MoveSavedDto,
  ) {
    return this.postsService.moveSavedPost(user.id, postId, dto.collectionId);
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

  @Get('posts/:postId/poll')
  async pollResults(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
  ) {
    await this.postsService.assertVisiblePost(user.id, postId);
    return this.polls.results(user.id, postId);
  }

  @Post('posts/:postId/poll')
  async votePoll(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() body: { option?: number },
  ) {
    await this.postsService.assertVisiblePost(user.id, postId);
    return this.polls.vote(user.id, postId, Number(body?.option));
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

  @Post('posts/:postId/comments/:commentId/pin')
  pinComment(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
  ) {
    return this.postsService.setPinnedComment(user.id, postId, commentId);
  }

  @Delete('posts/:postId/comments/pin')
  unpinComment(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
  ) {
    return this.postsService.setPinnedComment(user.id, postId, null);
  }

  @Post('posts/:postId/comments/:commentId/like')
  likeComment(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
  ) {
    return this.postsService.likeComment(user.id, postId, commentId);
  }

  @Delete('posts/:postId/comments/:commentId/like')
  unlikeComment(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Param('commentId') commentId: string,
  ) {
    return this.postsService.unlikeComment(user.id, postId, commentId);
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

  @Post('posts/:postId/pin')
  pin(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.setPinned(user.id, postId, true);
  }

  @Delete('posts/:postId/pin')
  unpin(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.setPinned(user.id, postId, false);
  }

  @Post('posts/:postId/collab')
  inviteCollab(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() body: { usernames?: string[] },
  ) {
    return this.postsService.inviteCollabs(
      user.id,
      postId,
      body.usernames ?? [],
    );
  }

  @Post('posts/:postId/collab/respond')
  respondCollab(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
    @Body() body: { accept?: boolean },
  ) {
    return this.postsService.respondCollab(
      user.id,
      postId,
      body.accept !== false,
    );
  }

  @Get('profiles/:username/posts')
  listByUsername(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.postsService.listByUsername(username, user.id);
  }

  @Get('profiles/:username/tagged')
  listTaggedByUsername(
    @Param('username') username: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.postsService.listTaggedByUsername(username, user.id);
  }

  @Delete('posts/:postId')
  remove(@CurrentUser() user: AuthUser, @Param('postId') postId: string) {
    return this.postsService.remove(user.id, postId);
  }
}
