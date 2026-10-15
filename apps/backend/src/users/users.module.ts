import { Module } from '@nestjs/common';
import { UsersAvatarService } from './users-avatar.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [UsersController],
  providers: [UsersService, UsersAvatarService],
  exports: [UsersService],
})
export class UsersModule {}
