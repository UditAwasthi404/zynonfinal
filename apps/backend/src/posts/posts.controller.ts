import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreatePostDto } from './dto/create-post.dto.js';
import { PostsService } from './posts.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post('posts')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.postsService.create(user.id, dto);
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
