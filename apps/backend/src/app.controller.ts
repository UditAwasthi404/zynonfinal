import { Controller, Get } from '@nestjs/common';
import { getAllFeatureFlags } from './common/feature-flags/feature-flags';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  health() {
    return this.appService.getHealth();
  }

  /** Public feature flags for clients (Z0). */
  @Get('features')
  features() {
    return getAllFeatureFlags();
  }
}
