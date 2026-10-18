import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { MemoryCacheService } from '../common/cache/memory-cache.service';

@Injectable()
export class ScheduledPublisherService {
  private readonly log = new Logger(ScheduledPublisherService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: MemoryCacheService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async publishDue() {
    const due = await this.prisma.post.findMany({
      where: {
        scheduledAt: { lte: new Date() },
        publishedAt: null,
      },
      take: 50,
      select: { id: true },
    });
    if (!due.length) return;
    for (const p of due) {
      await this.prisma.post.update({
        where: { id: p.id },
        data: {
          scheduledAt: null,
          publishedAt: new Date(),
        },
      });
    }
    this.cache.invalidate(`explore:`);
    this.log.log(`Published ${due.length} scheduled post(s)`);
  }
}
