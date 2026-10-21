import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  CurrentUser,
  type AuthUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateInstantDto } from './dto/create-instant.dto';
import { InstantsService } from './instants.service';

@Controller('instants')
@UseGuards(JwtAuthGuard)
export class InstantsController {
  constructor(private readonly instants: InstantsService) {}

  @Get('feed')
  feed(@CurrentUser() user: AuthUser) {
    return this.instants.feed(user.id);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.instants.mine(user.id);
  }

  @Post('media')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 12 * 1024 * 1024 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.instants.uploadMedia(user.id, file);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInstantDto) {
    return this.instants.create(user.id, dto);
  }

  @Post(':id/view')
  view(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.instants.markViewed(user.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.instants.remove(user.id, id);
  }
}
