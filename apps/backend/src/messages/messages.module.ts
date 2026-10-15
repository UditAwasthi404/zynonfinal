import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MessagesController } from './messages.controller';
import { MessagesGateway } from './messages.gateway';
import { MessagesRealtimeService } from './messages-realtime.service';
import { MessagesService } from './messages.service';
import { MESSAGES_SERVICE } from './messages.tokens';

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
