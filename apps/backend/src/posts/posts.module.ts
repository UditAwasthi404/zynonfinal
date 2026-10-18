import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostsController } from './posts.controller';
import { PostsLibraryService } from './posts-library.service';
import { PostsService } from './posts.service';
import { PostsUploadService } from './posts-upload.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PostsController],
  providers: [PostsService, PostsUploadService, PostsLibraryService],
  exports: [PostsService, PostsLibraryService],
})
export class PostsModule {}
