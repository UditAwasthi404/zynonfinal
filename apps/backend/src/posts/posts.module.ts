import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';
import { PostsUploadService } from './posts-upload.service.js';

@Module({
  imports: [NotificationsModule],
  controllers: [PostsController],
  providers: [PostsService, PostsUploadService],
  exports: [PostsService],
})
export class PostsModule {}
