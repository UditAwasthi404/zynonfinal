import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ReportReason, ReportStatus, ReportTargetType } from '@prisma/client';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ModerationService } from './moderation.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('settings/hidden-words')
  listWords(@CurrentUser() user: AuthUser) {
    return this.moderation.listHiddenWords(user.id);
  }

  @Post('settings/hidden-words')
  addWord(@CurrentUser() user: AuthUser, @Body() body: { word: string }) {
    return this.moderation.addHiddenWord(user.id, body.word ?? '');
  }

  @Delete('settings/hidden-words/:word')
  removeWord(@CurrentUser() user: AuthUser, @Param('word') word: string) {
    return this.moderation.removeHiddenWord(user.id, word);
  }

  @Post('settings/panic-mute')
  panicMute(
    @CurrentUser() user: AuthUser,
    @Body() body: { hours?: number },
  ) {
    return this.moderation.panicMute(user.id, body.hours ?? 24);
  }

  @Delete('settings/panic-mute')
  clearPanic(@CurrentUser() user: AuthUser) {
    return this.moderation.clearPanicMute(user.id);
  }

  @Post('reports')
  report(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      targetType: ReportTargetType;
      targetId: string;
      reason: ReportReason;
      details?: string;
    },
  ) {
    return this.moderation.createReport(user.id, body);
  }

  @Get('reports/mine')
  myReports(@CurrentUser() user: AuthUser) {
    return this.moderation.myReports(user.id);
  }

  @Get('moderation/reports')
  queue(@CurrentUser() user: AuthUser) {
    return this.moderation.queue(user.id);
  }

  @Patch('moderation/reports/:id')
  resolve(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { status: ReportStatus; reviewerNote?: string },
  ) {
    return this.moderation.resolve(user.id, id, body);
  }
}
