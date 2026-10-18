import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Put,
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
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersAvatarService } from './users-avatar.service';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersAvatarService: UsersAvatarService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.usersService.getSafeById(user.id);
  }

  @Patch('me')
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Put('me/encryption-key')
  setEncryptionKey(
    @CurrentUser() user: AuthUser,
    @Body() body: { publicKey?: string },
  ) {
    return this.usersService.setEncryptionPublicKey(
      user.id,
      body.publicKey ?? '',
    );
  }

  @Post('me/avatar')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersAvatarService.upload(user.id, file);
  }

  @Delete('me/avatar')
  removeAvatar(@CurrentUser() user: AuthUser) {
    return this.usersAvatarService.remove(user.id);
  }

  /** Register Expo / FCM / APNs push token for this device (Z3) */
  @Post('me/push-token')
  registerPushToken(
    @CurrentUser() user: AuthUser,
    @Body() body: { pushToken?: string; deviceId?: string },
  ) {
    return this.usersService.registerPushToken(
      user.id,
      body.deviceId ?? '',
      body.pushToken ?? '',
    );
  }
}
