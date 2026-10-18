import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InsightsService } from './insights.service';

@Controller('insights')
@UseGuards(JwtAuthGuard)
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get()
  summary(
    @CurrentUser() user: AuthUser,
    @Query('days') days?: string,
  ) {
    return this.insights.summary(user.id, days ? Number(days) : 30);
  }

  @Get('overview')
  overview(
    @CurrentUser() user: AuthUser,
    @Query('days') days?: string,
  ) {
    return this.insights.overview(user.id, days ? Number(days) : 30);
  }

  @Post('views')
  views(@CurrentUser() user: AuthUser, @Body() body: { ids?: unknown }) {
    return this.insights.recordViews(user.id, body?.ids);
  }

  @Get('export/:postId')
  exportPack(
    @CurrentUser() user: AuthUser,
    @Param('postId') postId: string,
  ) {
    return this.insights.exportPack(user.id, postId);
  }

  @Post('professional')
  professional(
    @CurrentUser() user: AuthUser,
    @Body() body: { enabled: boolean },
  ) {
    return this.insights.setProfessional(user.id, Boolean(body.enabled));
  }

  @Patch('bio-links')
  bioLinks(
    @CurrentUser() user: AuthUser,
    @Body() body: { links: { title: string; url: string }[] },
  ) {
    return this.insights.updateBioLinks(user.id, body.links ?? []);
  }
}
