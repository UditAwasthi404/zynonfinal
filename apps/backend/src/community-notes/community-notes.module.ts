import { Module } from '@nestjs/common';
import { PostsModule } from '../posts/posts.module';
import { CommunityNotesController } from './community-notes.controller';
import { CommunityNotesService } from './community-notes.service';

@Module({
  imports: [PostsModule],
  controllers: [CommunityNotesController],
  providers: [CommunityNotesService],
})
export class CommunityNotesModule {}
