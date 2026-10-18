import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { LiveStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LiveService {
  constructor(private readonly prisma: PrismaService) {}

  async goLive(
    hostId: string,
    opts?: {
      title?: string;
      isPrivate?: boolean;
      /** Practice mode — private to host only (Wave 9) */
      practice?: boolean;
    },
  ) {
    await this.prisma.liveSession.updateMany({
      where: { hostId, status: LiveStatus.LIVE },
      data: { status: LiveStatus.ENDED, endedAt: new Date() },
    });
    const practice = Boolean(opts?.practice);
    return this.prisma.liveSession.create({
      data: {
        hostId,
        title: opts?.title?.trim() || (practice ? 'Practice' : null),
        isPrivate: practice || Boolean(opts?.isPrivate),
        status: LiveStatus.LIVE,
      },
      include: {
        host: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  async schedule(
    hostId: string,
    opts: { title?: string; startsAt?: string },
  ) {
    const startsAt = opts.startsAt ? new Date(opts.startsAt) : null;
    if (startsAt && startsAt.getTime() < Date.now() - 60_000) {
      throw new BadRequestException('startsAt must be in the future');
    }
    return this.prisma.liveSession.create({
      data: {
        hostId,
        title: opts.title?.trim() || null,
        status: LiveStatus.SCHEDULED,
        startedAt: startsAt ?? new Date(Date.now() + 3600_000),
      },
      include: {
        host: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  async end(hostId: string, liveId: string, recordingUrl?: string) {
    const live = await this.prisma.liveSession.findFirst({
      where: { id: liveId, hostId },
    });
    if (!live) throw new NotFoundException('Live not found');
    return this.prisma.liveSession.update({
      where: { id: liveId },
      data: {
        status: LiveStatus.ENDED,
        endedAt: new Date(),
        recordingUrl: recordingUrl?.trim() || live.recordingUrl,
      },
    });
  }

  async listLive(viewerId: string) {
    const following = await this.prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    });
    const ids = following.map((f) => f.followingId);
    return this.prisma.liveSession.findMany({
      where: {
        status: LiveStatus.LIVE,
        OR: [
          { isPrivate: false, host: { status: UserStatus.ACTIVE, isPrivate: false } },
          { hostId: { in: ids } },
          { hostId: viewerId },
        ],
      },
      orderBy: { startedAt: 'desc' },
      take: 40,
      include: {
        host: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });
  }

  async get(viewerId: string, liveId: string) {
    const live = await this.prisma.liveSession.findUnique({
      where: { id: liveId },
      include: {
        host: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
        comments: {
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });
    if (!live) throw new NotFoundException('Live not found');
    if (live.isPrivate && live.hostId !== viewerId) {
      const follow = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: live.hostId,
          },
        },
      });
      if (!follow) throw new ForbiddenException('Private live');
    }
    return live;
  }

  async join(viewerId: string, liveId: string) {
    const live = await this.get(viewerId, liveId);
    if (live.status !== LiveStatus.LIVE) {
      throw new BadRequestException('Live has ended');
    }
    await this.prisma.liveSession.update({
      where: { id: liveId },
      data: { viewerCount: { increment: 1 } },
    });
    return { joined: true as const, liveId };
  }

  async comment(userId: string, liveId: string, text: string) {
    const trimmed = text.trim();
    if (!trimmed) throw new BadRequestException('Empty comment');
    await this.get(userId, liveId);
    return this.prisma.liveComment.create({
      data: { liveId, userId, text: trimmed.slice(0, 300) },
    });
  }

  async clipToReel(hostId: string, liveId: string) {
    const live = await this.prisma.liveSession.findFirst({
      where: { id: liveId, hostId },
    });
    if (!live) throw new NotFoundException('Live not found');
    if (!live.recordingUrl) {
      throw new BadRequestException('No recording available yet');
    }
    return {
      imageUrl: live.recordingUrl,
      caption: live.title ? `Live clip: ${live.title}` : 'Live clip',
      isReel: true,
      alsoOnFeed: false,
    };
  }
}
