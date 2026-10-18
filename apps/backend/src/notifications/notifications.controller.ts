import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ListNotificationsDto } from './dto/list-notifications.dto';
import { MarkReadDto } from './dto/mark-read.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListNotificationsDto) {
    return this.notifications.list(user.id, {
      cursor: query.cursor,
      limit: query.limit,
      extended: query.include === 'extended',
    });
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthUser, @Query('include') include?: string) {
    return this.notifications.unreadCount(user.id, include === 'extended');
  }

  @Patch('read')
  markRead(@CurrentUser() user: AuthUser, @Body() dto: MarkReadDto) {
    return this.notifications.markRead(user.id, dto.ids, dto.include === 'extended');
  }
}
