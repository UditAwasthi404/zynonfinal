import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuthService } from './auth.service.js';

@Injectable()
export class AccountCleanupService {
  private readonly logger = new Logger(AccountCleanupService.name);

  constructor(private readonly authService: AuthService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async purgeExpiredDeletions() {
    const count = await this.authService.purgeScheduledDeletions();
    if (count > 0) {
      this.logger.log(`Permanently deleted ${count} account(s) after grace period`);
    }
  }
}
