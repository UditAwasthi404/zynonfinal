import { Module } from '@nestjs/common';
import { UsersAvatarService } from './users-avatar.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersActivityService } from './users-activity.service';
import { UsernameBloomService } from './username-bloom.service';

@Module({
  controllers: [UsersController],
  providers: [
    UsersService,
    UsersAvatarService,
    UsersActivityService,
    UsernameBloomService,
  ],
  exports: [UsersService, UsernameBloomService],
})
export class UsersModule {}
