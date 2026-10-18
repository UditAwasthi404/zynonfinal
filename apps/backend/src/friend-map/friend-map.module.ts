import { Module } from '@nestjs/common';
import { FriendMapController } from './friend-map.controller';
import { FriendMapService } from './friend-map.service';

@Module({
  controllers: [FriendMapController],
  providers: [FriendMapService],
})
export class FriendMapModule {}
