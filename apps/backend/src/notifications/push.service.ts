import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { quietSelect, quietState } from '../settings/quiet';

type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  sound?: 'default';
};

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(private readonly prisma: PrismaService) {}

  async sendToUser(
    userId: string,
    payload: {
      title: string;
      body: string;
      data?: Record<string, string>;
    },
  ) {
    // Quiet mode / quiet hours: keep the in-app notification, skip the buzz.
    const settings = await this.prisma.userSettings
      .findUnique({ where: { userId }, select: quietSelect })
      .catch(() => null);
    if (quietState(settings).active) return { sent: 0, quiet: true };

    const devices = await this.prisma.device.findMany({
      where: {
        userId,
        pushToken: { not: null },
      },
      select: { pushToken: true },
    });

    const tokens = [
      ...new Set(
        devices
          .map((d) => d.pushToken?.trim())
          .filter((t): t is string => Boolean(t)),
      ),
    ].filter((t) => t.startsWith('ExponentPushToken') || t.startsWith('ExpoPushToken'));

    if (!tokens.length) return { sent: 0 };

    const messages: ExpoMessage[] = tokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      data: payload.data,
      sound: 'default',
    }));

    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.logger.warn(`Expo push failed ${res.status}: ${text.slice(0, 200)}`);
        return { sent: 0 };
      }
      return { sent: messages.length };
    } catch (err) {
      this.logger.warn(
        `Expo push error: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return { sent: 0 };
    }
  }
}
