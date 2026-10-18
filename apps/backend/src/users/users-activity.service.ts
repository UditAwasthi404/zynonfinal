import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const thumbSelect = {
  id: true,
  imageUrl: true,
  mediaType: true,
  isReel: true,
  caption: true,
  user: { select: { username: true, avatarUrl: true } },
} as const;

/** "Your activity", account status and "Download your information". */
@Injectable()
export class UsersActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async activity(
    userId: string,
    type: 'likes' | 'comments',
    cursor?: string,
    limit = 30,
  ) {
    const take = Math.min(Math.max(limit, 1), 60);
    const [likes, comments, posts, followsGiven] = await Promise.all([
      this.prisma.like.count({ where: { userId } }),
      this.prisma.comment.count({ where: { userId } }),
      this.prisma.post.count({ where: { userId } }),
      this.prisma.follow.count({ where: { followerId: userId } }),
    ]);
    const counts = { likes, comments, posts, following: followsGiven };
    if (type === 'comments') {
      const rows = await this.prisma.comment.findMany({
        where: { userId, ...(cursor ? { createdAt: { lt: new Date(cursor) } } : {}) },
        orderBy: { createdAt: 'desc' },
        take: take + 1,
        select: {
          id: true,
          text: true,
          createdAt: true,
          post: { select: thumbSelect },
        },
      });
      const page = rows.slice(0, take);
      return {
        counts,
        items: page.map((r) => ({
          id: r.id,
          kind: 'comment' as const,
          text: r.text,
          createdAt: r.createdAt,
          post: r.post,
        })),
        nextCursor:
          rows.length > take ? page[page.length - 1].createdAt.toISOString() : null,
      };
    }
    const rows = await this.prisma.like.findMany({
      where: { userId, ...(cursor ? { createdAt: { lt: new Date(cursor) } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: take + 1,
      select: { id: true, createdAt: true, post: { select: thumbSelect } },
    });
    const page = rows.slice(0, take);
    return {
      counts,
      items: page.map((r) => ({
        id: r.id,
        kind: 'like' as const,
        text: null,
        createdAt: r.createdAt,
        post: r.post,
      })),
      nextCursor:
        rows.length > take ? page[page.length - 1].createdAt.toISOString() : null,
    };
  }

  async accountStatus(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        status: true,
        createdAt: true,
        emailVerifiedAt: true,
        totpEnabled: true,
        deletionScheduledAt: true,
        verifiedAt: true,
      },
    });
    const [actioned, open] = await Promise.all([
      this.prisma.report.findMany({
        where: { reportedUserId: userId, status: 'ACTIONED' },
        orderBy: { resolvedAt: 'desc' },
        take: 20,
        select: {
          caseId: true,
          targetType: true,
          reason: true,
          resolvedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.report.count({
        where: { reportedUserId: userId, status: { in: ['OPEN', 'REVIEWING'] } },
      }),
    ]);
    const standing =
      user?.status === 'SUSPENDED'
        ? 'suspended'
        : actioned.length >= 3
          ? 'at_risk'
          : actioned.length > 0
            ? 'warned'
            : 'good';
    return {
      status: user?.status ?? 'ACTIVE',
      standing,
      memberSince: user?.createdAt ?? null,
      emailVerified: Boolean(user?.emailVerifiedAt),
      twoFactorEnabled: Boolean(user?.totpEnabled),
      verified: Boolean(user?.verifiedAt),
      deletionScheduledAt: user?.deletionScheduledAt ?? null,
      violations: actioned,
      pendingReviews: open,
    };
  }

  /** JSON archive of everything the user created (no other people's private data). */
  async exportData(userId: string) {
    const [user, posts, comments, likes, following, followers, stories, saved] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: {
            username: true,
            email: true,
            fullName: true,
            bio: true,
            pronouns: true,
            avatarUrl: true,
            accountType: true,
            createdAt: true,
          },
        }),
        this.prisma.post.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 5000,
          select: {
            id: true,
            caption: true,
            altText: true,
            location: true,
            imageUrl: true,
            mediaType: true,
            isReel: true,
            audioTitle: true,
            archivedAt: true,
            createdAt: true,
            media: { select: { url: true, mediaType: true, sortOrder: true } },
          },
        }),
        this.prisma.comment.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 10000,
          select: { id: true, postId: true, text: true, createdAt: true },
        }),
        this.prisma.like.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 10000,
          select: { postId: true, createdAt: true },
        }),
        this.prisma.follow.findMany({
          where: { followerId: userId },
          select: { createdAt: true, following: { select: { username: true } } },
        }),
        this.prisma.follow.findMany({
          where: { followingId: userId },
          select: { createdAt: true, follower: { select: { username: true } } },
        }),
        this.prisma.story.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 2000,
          select: { id: true, imageUrl: true, mediaType: true, caption: true, createdAt: true },
        }),
        this.prisma.savedPost.findMany({
          where: { userId },
          take: 5000,
          select: { postId: true, createdAt: true },
        }),
      ]);
    return {
      exportedAt: new Date().toISOString(),
      format: 'zynon-export-v1',
      profile: user,
      posts,
      comments,
      likes,
      following: following.map((f) => ({
        username: f.following.username,
        since: f.createdAt,
      })),
      followers: followers.map((f) => ({
        username: f.follower.username,
        since: f.createdAt,
      })),
      stories,
      saved,
    };
  }
}
