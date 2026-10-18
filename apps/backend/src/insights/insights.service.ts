import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, days = 30) {
    const d = [7, 30, 90].includes(days) ? days : 30;
    const since = new Date(Date.now() - d * 24 * 3600_000);

    const posts = await this.prisma.post.findMany({
      where: { userId, createdAt: { gte: since }, archivedAt: null },
      select: { id: true, isReel: true },
    });
    const postIds = posts.map((p) => p.id);

    const [likes, comments, saves, follows, profileViewsApprox] =
      await Promise.all([
        postIds.length
          ? this.prisma.like.count({
              where: { postId: { in: postIds }, createdAt: { gte: since } },
            })
          : 0,
        postIds.length
          ? this.prisma.comment.count({
              where: { postId: { in: postIds }, createdAt: { gte: since } },
            })
          : 0,
        postIds.length
          ? this.prisma.savedPost.count({
              where: { postId: { in: postIds }, createdAt: { gte: since } },
            })
          : 0,
        this.prisma.follow.count({
          where: { followingId: userId, createdAt: { gte: since } },
        }),
        // Approximate profile visits via follow requests + follows
        this.prisma.followRequest.count({
          where: { targetId: userId, createdAt: { gte: since } },
        }),
      ]);

    const reelsCount = posts.filter((p) => p.isReel).length;

    return {
      days: d,
      postsPublished: posts.length,
      reelsPublished: reelsCount,
      likes,
      comments,
      saves,
      newFollowers: follows,
      profileVisitsApprox: profileViewsApprox + follows,
      reachApprox: likes + comments + saves,
    };
  }

  async exportPack(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, userId },
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        hashtags: { include: { hashtag: true } },
        userTags: {
          include: {
            user: { select: { username: true } },
          },
        },
      },
    });
    if (!post) throw new NotFoundException('Post not found');
    return {
      format: 'zynon-post-pack-v1',
      exportedAt: new Date().toISOString(),
      post: {
        id: post.id,
        caption: post.caption,
        altText: post.altText,
        location: post.location,
        mediaType: post.mediaType,
        imageUrl: post.imageUrl,
        media: post.media.map((m) => ({
          url: m.url,
          mediaType: m.mediaType,
          sortOrder: m.sortOrder,
        })),
        hashtags: post.hashtags.map((h) => h.hashtag.name),
        taggedUsernames: post.userTags.map((t) => t.user.username),
        isReel: post.isReel,
        audioTitle: post.audioTitle,
        distributionDial: post.distributionDial,
        createdAt: post.createdAt,
      },
    };
  }

  async setProfessional(userId: string, enabled: boolean) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { isProfessional: enabled },
    });
    return { isProfessional: enabled };
  }

  async updateBioLinks(
    userId: string,
    links: { title: string; url: string }[],
  ) {
    const cleaned = links
      .slice(0, 5)
      .map((l) => ({
        title: l.title.trim().slice(0, 40),
        url: l.url.trim().slice(0, 500),
      }))
      .filter((l) => l.title && /^https?:\/\//i.test(l.url));
    await this.prisma.user.update({
      where: { id: userId },
      data: { bioLinks: cleaned },
    });
    return { bioLinks: cleaned };
  }
}
