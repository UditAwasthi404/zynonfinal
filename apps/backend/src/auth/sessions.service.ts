import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthEventType, type Session } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestContext } from './types/request-context.js';

export type SessionDeviceView = {
  id: string;
  current: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  lastActiveAt: Date;
  expiresAt: Date;
  absoluteExpiresAt: Date;
  createdAt: Date;
  device: {
    id: string;
    deviceKey: string;
    name: string | null;
    platform: string;
    osVersion: string | null;
    appVersion: string | null;
    lastSeenAt: Date;
  };
};

@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listActiveSessions(
    userId: string,
    currentSessionId: string,
  ): Promise<SessionDeviceView[]> {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        absoluteExpiresAt: { gt: new Date() },
      },
      include: { device: true },
      orderBy: { lastActiveAt: 'desc' },
    });

    return sessions.map((session) => ({
      id: session.id,
      current: session.id === currentSessionId,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      lastActiveAt: session.lastActiveAt,
      expiresAt: session.expiresAt,
      absoluteExpiresAt: session.absoluteExpiresAt,
      createdAt: session.createdAt,
      device: {
        id: session.device.id,
        deviceKey: session.device.deviceKey,
        name: session.device.name,
        platform: session.device.platform,
        osVersion: session.device.osVersion,
        appVersion: session.device.appVersion,
        lastSeenAt: session.device.lastSeenAt,
      },
    }));
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    currentSessionId: string,
    ctx: RequestContext,
  ): Promise<{ success: true }> {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session || session.revokedAt) {
      throw new NotFoundException('Session not found');
    }

    await this.revoke(session, 'user_revoked', ctx, userId);

    return { success: true };
  }

  async revokeAllOtherSessions(
    userId: string,
    currentSessionId: string,
    ctx: RequestContext,
  ): Promise<{ revoked: number }> {
    const result = await this.prisma.session.updateMany({
      where: {
        userId,
        id: { not: currentSessionId },
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
        revokedReason: 'user_logout_others',
      },
    });

    await this.prisma.authEvent.create({
      data: {
        userId,
        sessionId: currentSessionId,
        type: AuthEventType.LOGOUT_ALL,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { revoked: result.count, keep: currentSessionId },
      },
    });

    return { revoked: result.count };
  }

  async assertActiveSession(sessionId: string): Promise<Session> {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.revokedAt) {
      throw new ForbiddenException('Session is no longer valid');
    }

    const now = new Date();
    if (session.expiresAt < now || session.absoluteExpiresAt < now) {
      throw new ForbiddenException('Session expired');
    }

    return session;
  }

  async revoke(
    session: Session,
    reason: string,
    ctx: RequestContext,
    userId?: string,
  ): Promise<void> {
    if (session.revokedAt) return;

    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        revokedAt: new Date(),
        revokedReason: reason,
      },
    });

    await this.prisma.authEvent.create({
      data: {
        userId: userId ?? session.userId,
        sessionId: session.id,
        type: AuthEventType.SESSION_REVOKED,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { reason },
      },
    });
  }
}
