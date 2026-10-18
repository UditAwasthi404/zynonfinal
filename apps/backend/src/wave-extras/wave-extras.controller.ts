import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { WaveExtrasService } from './wave-extras.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class WaveExtrasController {
  constructor(private readonly extras: WaveExtrasService) {}

  @Post('ai/caption-suggest')
  captionSuggest(
    @CurrentUser() _user: AuthUser,
    @Body()
    body: { location?: string; hashtags?: string[]; mood?: string },
  ) {
    return this.extras.suggestCaption(body ?? {});
  }

  @Get('qr/:username')
  qr(@Param('username') username: string) {
    return this.extras.profileQr(username);
  }

  @Post('users/me/verification-request')
  requestVerification(@CurrentUser() user: AuthUser) {
    return this.extras.requestVerification(user.id);
  }

  @Get('shop')
  shopMine(@CurrentUser() user: AuthUser) {
    return this.extras.listShop(user.id);
  }

  @Get('shop/:username')
  shopUser(
    @CurrentUser() user: AuthUser,
    @Param('username') username: string,
  ) {
    return this.extras.listShop(user.id, username);
  }

  @Post('shop')
  createProduct(
    @CurrentUser() user: AuthUser,
    @Body()
    body: {
      title?: string;
      description?: string;
      priceCents?: number;
      currency?: string;
      imageUrl?: string;
      url?: string;
    },
  ) {
    return this.extras.createShopProduct(user.id, body ?? {});
  }

  @Delete('shop/:id')
  deleteProduct(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.extras.deleteShopProduct(user.id, id);
  }

  @Get('map/places')
  mapPlaces(
    @CurrentUser() user: AuthUser,
    @Query('limit') limit?: string,
  ) {
    const n = limit ? Number(limit) : 40;
    return this.extras.mapPlaces(
      user.id,
      Number.isFinite(n) ? Math.min(80, Math.max(1, n)) : 40,
    );
  }

  @Get('reels/templates')
  templates() {
    return this.extras.reelTemplates();
  }
}
