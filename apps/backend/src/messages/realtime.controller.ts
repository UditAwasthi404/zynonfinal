import {
  Controller,
  Get,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SkipThrottle } from '../common/throttle';
import { MessagesRealtimeService } from './messages-realtime.service';

@Controller('realtime')
@UseGuards(JwtAuthGuard)
@SkipThrottle()
export class RealtimeController {
  constructor(private readonly realtime: MessagesRealtimeService) {}

  /**
   * Ably TokenRequest (subscribe-only on `user:<me>`). 503 means Ably isn't
   * configured on this server and clients should fall back to Socket.IO.
   */
  @Get('token')
  async token(@CurrentUser() user: AuthUser) {
    const tokenRequest = await this.realtime.createClientTokenRequest(user.id);
    if (!tokenRequest) {
      throw new ServiceUnavailableException({
        message: 'Realtime provider not configured',
        provider: 'socket',
      });
    }
    return tokenRequest;
  }
}
