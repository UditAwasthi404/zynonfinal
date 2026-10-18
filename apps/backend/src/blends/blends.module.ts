import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostsModule } from '../posts/posts.module';
import { BlendsController } from './blends.controller';
import { BlendsService } from './blends.service';
import { FriendshipController } from './friendship.controller';
import { FriendshipService } from './friendship.service';

@Module({
  imports: [PostsModule, NotificationsModule],
  controllers: [BlendsController, FriendshipController],
  providers: [BlendsService, FriendshipService],
})
export class BlendsModule {}
