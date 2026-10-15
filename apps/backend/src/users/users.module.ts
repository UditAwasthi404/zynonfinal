import { Module } from '@nestjs/common';
import { UsersAvatarService } from './users-avatar.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  controllers: [UsersController],
  providers: [UsersService, UsersAvatarService],
  exports: [UsersService],
})
export class UsersModule {}
