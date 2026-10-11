import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FollowRequestStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export type PublicProfile = {
  id: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  isFollowing: boolean;
  isPrivate: boolean;
  hasPendingRequest: boolean;
  canViewContent: boolean;
  isBlockedByViewer: boolean;
};

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getByUsername(
    username: string,
    viewerId: string,
  ): Promise<PublicProfile> {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('User not found');
    }

    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: user.id },
          { blockerId: user.id, blockedId: viewerId },
        ],
      },
    });
    if (blocked) {
      throw new NotFoundException('User not found');
    }

    const isOwnProfile = viewerId === user.id;

    const [postsCount, followersCount, followingCount, follow, pending] =
      await Promise.all([
        this.prisma.post.count({ where: { userId: user.id } }),
        this.prisma.follow.count({ where: { followingId: user.id } }),
        this.prisma.follow.count({ where: { followerId: user.id } }),
        this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: viewerId,
              followingId: user.id,
            },
          },
        }),
        this.prisma.followRequest.findUnique({
          where: {
            requesterId_targetId: {
              requesterId: viewerId,
              targetId: user.id,
            },
          },
        }),
      ]);

    const isFollowing = Boolean(follow);
    const canViewContent =
      isOwnProfile || !user.isPrivate || isFollowing;

    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      postsCount: canViewContent ? postsCount : postsCount,
      followersCount,
      followingCount,
      isOwnProfile,
      isFollowing,
      isPrivate: user.isPrivate,
      hasPendingRequest:
        !isFollowing &&
        pending?.status === FollowRequestStatus.PENDING,
      canViewContent,
      isBlockedByViewer: false,
    };
  }

  async follow(viewerId: string, username: string) {
    const target = await this.requireActiveUser(username);
    if (target.id === viewerId) {
      throw new BadRequestException('You cannot follow yourself');
    }
    await this.assertNotBlocked(viewerId, target.id);

    const existing = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: target.id,
        },
      },
    });
    if (existing) {
      throw new ConflictException('Already following');
    }

    if (target.isPrivate) {
      const req = await this.prisma.followRequest.upsert({
        where: {
          requesterId_targetId: {
            requesterId: viewerId,
            targetId: target.id,
          },
        },
        create: {
          requesterId: viewerId,
          targetId: target.id,
          status: FollowRequestStatus.PENDING,
        },
        update: { status: FollowRequestStatus.PENDING },
      });
      return {
        following: false as const,
        requested: true as const,
        requestId: req.id,
      };
    }

    try {
      await this.prisma.follow.create({
        data: { followerId: viewerId, followingId: target.id },
      });
    } catch {
      throw new ConflictException('Already following');
    }

    await this.prisma.followRequest.deleteMany({
      where: { requesterId: viewerId, targetId: target.id },
    });

    return { following: true as const, requested: false as const };
  }

  async unfollow(viewerId: string, username: string) {
    const target = await this.requireActiveUser(username);
    await this.prisma.follow.deleteMany({
      where: { followerId: viewerId, followingId: target.id },
    });
    await this.prisma.followRequest.deleteMany({
      where: {
        requesterId: viewerId,
        targetId: target.id,
        status: FollowRequestStatus.PENDING,
      },
    });
    return { following: false as const, requested: false as const };
  }

  async listFollowers(username: string, viewerId: string) {
    const target = await this.requireActiveUser(username);
    await this.assertCanSeeLists(target, viewerId);

    const rows = await this.prisma.follow.findMany({
      where: { followingId: target.id },
      include: {
        follower: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const ids = rows.map((r) => r.followerId);
    const viewerFollows = await this.prisma.follow.findMany({
      where: { followerId: viewerId, followingId: { in: ids } },
      select: { followingId: true },
    });
    const set = new Set(viewerFollows.map((f) => f.followingId));

    return rows.map((row) => ({
      ...row.follower,
      isFollowing: set.has(row.follower.id),
      isOwnProfile: row.follower.id === viewerId,
    }));
  }

  async listFollowing(username: string, viewerId: string) {
    const target = await this.requireActiveUser(username);
    await this.assertCanSeeLists(target, viewerId);

    const rows = await this.prisma.follow.findMany({
      where: { followerId: target.id },
      include: {
        following: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const ids = rows.map((r) => r.followingId);
    const viewerFollows = await this.prisma.follow.findMany({
      where: { followerId: viewerId, followingId: { in: ids } },
      select: { followingId: true },
    });
    const set = new Set(viewerFollows.map((f) => f.followingId));

    return rows.map((row) => ({
      ...row.following,
      isFollowing: set.has(row.following.id),
      isOwnProfile: row.following.id === viewerId,
    }));
  }

  private async assertCanSeeLists(
    target: { id: string; isPrivate: boolean },
    viewerId: string,
  ) {
    if (target.id === viewerId || !target.isPrivate) return;
    const follow = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: target.id,
        },
      },
    });
    if (!follow) {
      throw new ForbiddenException(
        'This account is private. Follow to see their followers and following.',
      );
    }
  }

  private async assertNotBlocked(a: string, b: string) {
    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
    if (blocked) {
      throw new NotFoundException('User not found');
    }
  }

  private async requireActiveUser(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('User not found');
    }
    return user;
  }
}
