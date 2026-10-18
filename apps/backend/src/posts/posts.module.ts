import { PostsPollsService } from './posts-polls.service';
import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostsController } from './posts.controller';
import { PostsLibraryService } from './posts-library.service';
import { PostsService } from './posts.service';
import { PostsUploadService } from './posts-upload.service';
import { ScheduledPublisherService } from './scheduled-publisher.service';

@Module({
  imports: [NotificationsModule],
  controllers: [PostsController],
  providers: [
    PostsService,
    PostsUploadService,
    PostsLibraryService,
    ScheduledPublisherService,
    PostsPollsService,
  ],
  exports: [PostsService, PostsLibraryService],
})
export class PostsModule {}

