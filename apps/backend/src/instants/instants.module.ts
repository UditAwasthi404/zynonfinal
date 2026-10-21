import { Module } from '@nestjs/common';
import { InstantsController } from './instants.controller';
import { InstantsService } from './instants.service';

@Module({
  controllers: [InstantsController],
  providers: [InstantsService],
})
export class InstantsModule {}
