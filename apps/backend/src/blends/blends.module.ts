import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostsModule } from '../posts/posts.module';
import { BlendsController } from './blends.controller';
import { BlendsService } from './blends.service';

@Module({
  imports: [PostsModule, NotificationsModule],
  controllers: [BlendsController],
  providers: [BlendsService],
})
export class BlendsModule {}
