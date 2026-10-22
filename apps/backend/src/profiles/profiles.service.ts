import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FollowRequestStatus,
  NotificationType,
  UserStatus,
} from '@prisma/client';
import { MemoryCacheService } from '../common/cache/memory-cache.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export type PublicProfile = {
  id: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  profileMusicTitle: string | null;
  profileMusicArtist: string | null;
  profileMusicVideoId: string | null;
  profileMusicUrl: string | null;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  isFollowing: boolean;
  isPrivate: boolean;
  hasPendingRequest: boolean;
  canViewContent: boolean;
  isBlockedByViewer: boolean;
  /** Accounts that joined through this user's invite link. */
  invitesCount: number;
};

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly cache: MemoryCacheService,
  ) {}

  private bustSocialCaches(viewerId: string) {
    this.cache.invalidate(`suggestions:${viewerId}`);
    this.cache.invalidate(`search:${viewerId}:`);
    this.cache.invalidate(`explore:${viewerId}:`);
  }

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

    const [postsCount, followersCount, followingCount, follow, pending, invitesCount] =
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
        this.prisma.user.count({
          where: { invitedById: user.id, status: UserStatus.ACTIVE },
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
      profileMusicTitle: user.profileMusicTitle ?? null,
      profileMusicArtist: user.profileMusicArtist ?? null,
      profileMusicVideoId: user.profileMusicVideoId ?? null,
      profileMusicUrl: user.profileMusicUrl ?? null,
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
      invitesCount,
    };
  }

  /**
   * Record who invited the viewer (from a ?ref= invite link). One-shot,
   * only within 14 days of sign-up, never yourself.
   */
  async setInvitedBy(viewerId: string, inviterUsername: string) {
    const me = await this.prisma.user.findUnique({
      where: { id: viewerId },
      select: { invitedById: true, createdAt: true },
    });
    if (!me) throw new NotFoundException('User not found');
    if (me.invitedById) return { recorded: false, reason: 'already-set' as const };
    if (Date.now() - me.createdAt.getTime() > 14 * 24 * 3600 * 1000) {
      return { recorded: false, reason: 'too-late' as const };
    }
    const inviter = await this.requireActiveUser(inviterUsername);
    if (inviter.id === viewerId) {
      throw new BadRequestException('You cannot invite yourself');
    }
    await this.prisma.user.updateMany({
      where: { id: viewerId, invitedById: null },
      data: { invitedById: inviter.id },
    });
    return { recorded: true as const };
  }

  async follow(viewerId: string, username: string) {
    this.bustSocialCaches(viewerId);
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
      void this.notifications.create({
        recipientId: target.id,
        actorId: viewerId,
        type: NotificationType.FOLLOW_REQUEST,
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

    void this.notifications.create({
      recipientId: target.id,
      actorId: viewerId,
      type: NotificationType.FOLLOW,
    });

    return { following: true as const, requested: false as const };
  }

  async unfollow(viewerId: string, username: string) {
    this.bustSocialCaches(viewerId);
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

  async search(viewerId: string, q: string) {
    const query = q.trim().replace(/^@/, '').toLowerCase();
    if (query.length < 1) return [];

    return this.cache.getOrSet(
      `search:${viewerId}:${query}`,
      45_000,
      async () => {
        const blocked = await this.prisma.block.findMany({
          where: {
            OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
          },
          select: { blockerId: true, blockedId: true },
        });
        const blockedIds = new Set<string>();
        for (const row of blocked) {
          blockedIds.add(
            row.blockerId === viewerId ? row.blockedId : row.blockerId,
          );
        }

        const rows = await this.prisma.user.findMany({
          where: {
            status: UserStatus.ACTIVE,
            id: { notIn: [...blockedIds, viewerId] },
            OR: [
              { username: { contains: query, mode: 'insensitive' } },
              { fullName: { contains: query, mode: 'insensitive' } },
            ],
          },
          take: 20,
          orderBy: { username: 'asc' },
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        });

        const ids = rows.map((r) => r.id);
        const follows = await this.prisma.follow.findMany({
          where: { followerId: viewerId, followingId: { in: ids } },
          select: { followingId: true },
        });
        const followingSet = new Set(follows.map((f) => f.followingId));

        return rows.map((r) => ({
          ...r,
          isFollowing: followingSet.has(r.id),
          isOwnProfile: false as const,
        }));
      },
    );
  }

  /** People followed by accounts you follow, then recent signups as fill. */
  async suggestions(viewerId: string) {
    return this.cache.getOrSet(`suggestions:${viewerId}`, 90_000, () =>
      this.suggestionsUncached(viewerId),
    );
  }

  private async suggestionsUncached(viewerId: string) {
    const blocked = await this.prisma.block.findMany({
      where: {
        OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
      },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = new Set<string>();
    for (const row of blocked) {
      blockedIds.add(
        row.blockerId === viewerId ? row.blockedId : row.blockerId,
      );
    }

    const following = await this.prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    });
    const followingIds = following.map((f) => f.followingId);
    const exclude = new Set([viewerId, ...blockedIds, ...followingIds]);

    const candidateIds: string[] = [];
    if (followingIds.length > 0) {
      const secondHop = await this.prisma.follow.findMany({
        where: {
          followerId: { in: followingIds },
          followingId: { notIn: [...exclude] },
        },
        select: { followingId: true },
        take: 80,
      });
      const counts = new Map<string, number>();
      for (const row of secondHop) {
        counts.set(row.followingId, (counts.get(row.followingId) ?? 0) + 1);
      }
      candidateIds.push(
        ...[...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([id]) => id)
          .slice(0, 40),
      );
    }

    if (candidateIds.length < 40) {
      const fillers = await this.prisma.user.findMany({
        where: {
          status: UserStatus.ACTIVE,
          id: { notIn: [...exclude, ...candidateIds] },
        },
        orderBy: { createdAt: 'desc' },
        take: 40 - candidateIds.length,
        select: { id: true },
      });
      candidateIds.push(...fillers.map((u) => u.id));
    }

    if (candidateIds.length === 0) return [];

    const users = await this.prisma.user.findMany({
      where: { id: { in: candidateIds }, status: UserStatus.ACTIVE },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
      },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return candidateIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((u) => ({
        ...u!,
        isFollowing: false as const,
        isOwnProfile: false as const,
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
