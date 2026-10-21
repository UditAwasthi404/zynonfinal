import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InstantAudience, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { ObjectStorageService } from '../storage/object-storage.service';

const INSTANT_TTL_MS = 24 * 60 * 60 * 1000;

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const authorSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

@Injectable()
export class InstantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorageService,
  ) {}

  async uploadMedia(userId: string, file: Express.Multer.File | undefined) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('File required');
    }
    const fallbackExt = IMAGE_TYPES[file.mimetype];
    if (!fallbackExt) {
      throw new BadRequestException('Instants must be photos');
    }
    const ext = extname(file.originalname).toLowerCase() || fallbackExt;
    const put = await this.storage.putObject({
      key: `instants/${userId}/${randomUUID()}${ext}`,
      body: file.buffer,
      contentType: file.mimetype,
    });
    return { url: put.url };
  }

  async create(
    userId: string,
    input: { mediaUrl: string; caption?: string; audience?: InstantAudience },
  ) {
    const imageUrl = input.mediaUrl.trim();
    if (!imageUrl) throw new BadRequestException('mediaUrl required');

    const instant = await this.prisma.instant.create({
      data: {
        userId,
        imageUrl,
        caption: input.caption?.trim() || null,
        audience: input.audience ?? InstantAudience.FOLLOWERS,
        expiresAt: new Date(Date.now() + INSTANT_TTL_MS),
      },
      include: { user: { select: authorSelect } },
    });
    return toDto(instant);
  }

  /**
   * Unseen instants from people the viewer follows. Close-friends instants
   * only show if the author has the viewer on one of their lists.
   */
  async feed(viewerId: string) {
    const [following, blocks, closeFriendOf] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      }),
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.closeFriend.findMany({
        where: { friendId: viewerId },
        select: { ownerId: true },
      }),
    ]);

    const blocked = new Set(
      blocks.map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId)),
    );
    const authorIds = following
      .map((f) => f.followingId)
      .filter((id) => !blocked.has(id));
    if (authorIds.length === 0) return [];
    const cfOwners = [...new Set(closeFriendOf.map((c) => c.ownerId))];

    const rows = await this.prisma.instant.findMany({
      where: {
        userId: { in: authorIds },
        expiresAt: { gt: new Date() },
        views: { none: { viewerId } },
        user: { status: UserStatus.ACTIVE },
        OR: [
          { audience: InstantAudience.FOLLOWERS },
          {
            audience: InstantAudience.CLOSE_FRIENDS,
            userId: { in: cfOwners },
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { user: { select: authorSelect } },
    });
    return rows.map(toDto);
  }

  /** The viewer's own live instants, with how many people saw each. */
  async mine(userId: string) {
    const rows = await this.prisma.instant.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: authorSelect },
        _count: { select: { views: true } },
      },
    });
    return rows.map((r) => ({ ...toDto(r), viewsCount: r._count.views }));
  }

  async markViewed(viewerId: string, instantId: string) {
    const instant = await this.prisma.instant.findUnique({
      where: { id: instantId },
      select: { id: true, userId: true, audience: true, expiresAt: true },
    });
    if (!instant || instant.expiresAt <= new Date()) {
      throw new NotFoundException('Instant not found');
    }
    if (instant.userId === viewerId) return { viewed: true as const };
    await this.assertCanView(viewerId, instant);

    await this.prisma.instantView.upsert({
      where: { instantId_viewerId: { instantId, viewerId } },
      create: { instantId, viewerId },
      update: {},
    });
    return { viewed: true as const };
  }

  async remove(userId: string, instantId: string) {
    const instant = await this.prisma.instant.findUnique({
      where: { id: instantId },
      select: { userId: true, imageUrl: true },
    });
    if (!instant) throw new NotFoundException('Instant not found');
    if (instant.userId !== userId) {
      throw new ForbiddenException('You can only delete your own instants');
    }
    await this.prisma.instant.delete({ where: { id: instantId } });
    await this.storage.deleteObject(instant.imageUrl);
    return { deleted: true as const };
  }

  private async assertCanView(
    viewerId: string,
    instant: { userId: string; audience: InstantAudience },
  ) {
    const [follows, blocked, closeFriend] = await Promise.all([
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: instant.userId,
          },
        },
      }),
      this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: instant.userId },
            { blockerId: instant.userId, blockedId: viewerId },
          ],
        },
      }),
      instant.audience === InstantAudience.CLOSE_FRIENDS
        ? this.prisma.closeFriend.findFirst({
            where: { ownerId: instant.userId, friendId: viewerId },
          })
        : Promise.resolve(true),
    ]);
    if (!follows || blocked || !closeFriend) {
      throw new NotFoundException('Instant not found');
    }
  }
}

function toDto(i: {
  id: string;
  imageUrl: string;
  caption: string | null;
  audience: InstantAudience;
  createdAt: Date;
  expiresAt: Date;
  user: { id: string; username: string; fullName: string | null; avatarUrl: string | null };
}) {
  return {
    id: i.id,
    imageUrl: i.imageUrl,
    caption: i.caption,
    audience: i.audience,
    createdAt: i.createdAt,
    expiresAt: i.expiresAt,
    user: i.user,
  };
}
