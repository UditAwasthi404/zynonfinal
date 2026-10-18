import { Module } from '@nestjs/common';
import { PostsModule } from '../posts/posts.module';
import { RankingController } from './ranking.controller';

@Module({
  imports: [PostsModule],
  controllers: [RankingController],
})
export class RankingModule {}
