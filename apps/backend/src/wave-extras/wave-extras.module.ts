import { Module } from '@nestjs/common';
import { WaveExtrasController } from './wave-extras.controller';
import { WaveExtrasService } from './wave-extras.service';

@Module({
  controllers: [WaveExtrasController],
  providers: [WaveExtrasService],
  exports: [WaveExtrasService],
})
export class WaveExtrasModule {}
