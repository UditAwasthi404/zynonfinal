import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { MemoryCacheModule } from './common/cache/memory-cache.module';
import { IdempotencyInterceptor } from './common/idempotency.interceptor';
import { TimingInterceptor } from './common/timing.interceptor';
import { ThrottleGuard } from './common/throttle';
import { MailModule } from './mail/mail.module';
import { ChannelsModule } from './channels/channels.module';
import { CommunitiesModule } from './communities/communities.module';
import { FriendMapModule } from './friend-map/friend-map.module';
import { CommunityNotesModule } from './community-notes/community-notes.module';
import { BlendsModule } from './blends/blends.module';
import { InsightsModule } from './insights/insights.module';
import { InstantsModule } from './instants/instants.module';
import { LiveModule } from './live/live.module';
import { MessagesModule } from './messages/messages.module';
import { ModerationModule } from './moderation/moderation.module';
import { MusicModule } from './music/music.module';
import { NotesModule } from './notes/notes.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PostsModule } from './posts/posts.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfilesModule } from './profiles/profiles.module';
import { RankingModule } from './ranking/ranking.module';
import { ReelsModule } from './reels/reels.module';
import { SettingsModule } from './settings/settings.module';
import { ObjectStorageModule } from './storage/object-storage.module';
import { StoriesModule } from './stories/stories.module';
import { SyncModule } from './sync/sync.module';
import { UsersModule } from './users/users.module';
import { WaveExtrasModule } from './wave-extras/wave-extras.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ScheduleModule.forRoot(),
    MemoryCacheModule,
    MailModule,
    ObjectStorageModule,
    PrismaModule,
    ModerationModule,
    UsersModule,
    AuthModule,
    ProfilesModule,
    PostsModule,
    ReelsModule,
    NotesModule,
    MusicModule,
    InsightsModule,
    LiveModule,
    ChannelsModule,
    CommunitiesModule,
    FriendMapModule,
    CommunityNotesModule,
    BlendsModule,
    RankingModule,
    SettingsModule,
    MessagesModule,
    NotificationsModule,
    StoriesModule,
    InstantsModule,
    SyncModule,
    WaveExtrasModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottleGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TimingInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
  ],
})
export class AppModule {}
