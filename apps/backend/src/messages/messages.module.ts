import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MessagesController } from './messages.controller.js';
import { MessagesGateway } from './messages.gateway.js';
import { MessagesRealtimeService } from './messages-realtime.service.js';
import { MessagesService } from './messages.service.js';
import { MESSAGES_SERVICE } from './messages.tokens.js';

@Module({
  imports: [AuthModule],
  controllers: [MessagesController],
  providers: [
    MessagesRealtimeService,
    MessagesService,
    { provide: MESSAGES_SERVICE, useExisting: MessagesService },
    MessagesGateway,
  ],
  exports: [MessagesService, MessagesGateway, MessagesRealtimeService],
})
export class MessagesModule {}
