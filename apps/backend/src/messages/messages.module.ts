import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { MessagesController } from './messages.controller';
import { MessagesFeaturesService } from './messages-features.service';
import { MessagesGateway } from './messages.gateway';
import { MessagesRealtimeService } from './messages-realtime.service';
import { MessagesService } from './messages.service';
import { RealtimeFlushInterceptor } from './realtime-flush.interceptor';
import { RealtimeController } from './realtime.controller';
import { MESSAGES_SERVICE } from './messages.tokens';

@Module({
  imports: [AuthModule],
  controllers: [MessagesController, RealtimeController],
  providers: [
    MessagesRealtimeService,
    MessagesService,
    MessagesFeaturesService,
    { provide: MESSAGES_SERVICE, useExisting: MessagesService },
    MessagesGateway,
    { provide: APP_INTERCEPTOR, useClass: RealtimeFlushInterceptor },
  ],
  exports: [
    MessagesService,
    MessagesFeaturesService,
    MessagesGateway,
    MessagesRealtimeService,
  ],
})
export class MessagesModule {}
