import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { PostsUploadService } from './posts-upload.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PostsController],
  providers: [PostsService, PostsUploadService],
  exports: [PostsService],
})
export class PostsModule {}
