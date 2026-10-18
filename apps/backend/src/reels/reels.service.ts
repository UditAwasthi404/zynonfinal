import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaKind, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PostsService } from '../posts/posts.service';

const authorSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

@Injectable()
export class ReelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
  ) {}

  async forYou(viewerId: string, opts?: { cursor?: string; limit?: number }) {
    return this.listReels(viewerId, { ...opts, mode: 'foryou' });
  }

  async following(viewerId: string, opts?: { cursor?: string; limit?: number }) {
    return this.listReels(viewerId, { ...opts, mode: 'following' });
  }

  async byUsername(username: string, viewerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('User not found');
    }
    const follow =
      user.id === viewerId
        ? null
        : await this.prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: viewerId,
                followingId: user.id,
              },
            },
          });
    if (user.isPrivate && user.id !== viewerId && !follow) {
      throw new ForbiddenException('This account is private');
    }
    const rows = await this.prisma.post.findMany({
      where: {
        userId: user.id,
        archivedAt: null,
        scheduledAt: null,
        ...(user.id === viewerId || follow ? {} : { followersOnly: false }),
        OR: [{ isReel: true }, { mediaType: MediaKind.VIDEO }],
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 60,
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        audioTitle: true,
        audioUrl: true,
        remixOfId: true,
        user: { select: authorSelect },
      },
    });
    return this.posts.enrichPostsPublic(viewerId, rows);
  }

  async create(
    userId: string,
    dto: {
      imageUrl: string;
      caption?: string;
      audioTitle?: string;
      audioUrl?: string;
      remixOfId?: string;
      alsoOnFeed?: boolean;
      aspectRatio?: number;
    },
  ) {
    return this.posts.create(userId, {
      imageUrl: dto.imageUrl,
      mediaType: MediaKind.VIDEO,
      caption: dto.caption,
      isReel: true,
      alsoOnFeed: dto.alsoOnFeed ?? false,
      audioTitle: dto.audioTitle,
      audioUrl: dto.audioUrl,
      remixOfId: dto.remixOfId,
      aspectRatio: dto.aspectRatio,
    });
  }

  async remix(userId: string, sourceId: string, imageUrl: string, caption?: string) {
    const source = await this.prisma.post.findUnique({ where: { id: sourceId } });
    if (!source || source.archivedAt) throw new NotFoundException('Reel not found');
    return this.create(userId, {
      imageUrl,
      caption: caption ?? `Remix of original`,
      remixOfId: source.id,
      audioTitle: source.audioTitle ?? undefined,
      audioUrl: source.audioUrl ?? undefined,
      alsoOnFeed: false,
    });
  }

  /**
   * "Use this audio" page: every reel the viewer may see that uses the same
   * sound (matched case-insensitively on the stored `Title · Artist`).
   */
  async audioPage(viewerId: string, rawTitle: string) {
    const title = rawTitle?.trim().slice(0, 200);
    if (!title) throw new BadRequestException('Missing audio');
    const [following, blocked] = await Promise.all([
      this.prisma.follow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
    ]);
    const followingIds = following.map((f) => f.followingId);
    const blockedIds = blocked.map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId));
    const where = {
      audioTitle: { equals: title, mode: 'insensitive' as const },
      archivedAt: null,
      scheduledAt: null,
      OR: [{ isReel: true }, { mediaType: MediaKind.VIDEO }],
      userId: { notIn: blockedIds },
      user: { status: UserStatus.ACTIVE },
      AND: [
        {
          OR: [
            { userId: viewerId },
            { userId: { in: followingIds } },
            { followersOnly: false, user: { isPrivate: false } },
          ],
        },
      ],
    };
    const [total, rows, original] = await Promise.all([
      this.prisma.post.count({ where }),
      this.prisma.post.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 60,
        select: {
          id: true,
          imageUrl: true,
          mediaType: true,
          aspectRatio: true,
          caption: true,
          createdAt: true,
          userId: true,
          archivedAt: true,
          isReel: true,
          audioTitle: true,
          audioUrl: true,
          remixOfId: true,
          user: { select: authorSelect },
        },
      }),
      this.prisma.post.findFirst({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true, audioTitle: true, audioUrl: true, user: { select: authorSelect } },
      }),
    ]);
    const items = await this.posts.enrichPostsPublic(viewerId, rows);
    const display = original?.audioTitle ?? rows[0]?.audioTitle ?? title;
    const [songTitle, ...artistParts] = display.split(' · ');
    return {
      audioTitle: display,
      title: songTitle,
      artist: artistParts.join(' · ') || null,
      audioUrl: original?.audioUrl ?? rows.find((r) => r.audioUrl)?.audioUrl ?? null,
      reelsCount: total,
      originalPostId: original?.id ?? null,
      originalAuthor: original?.user ?? null,
      items,
    };
  }

  async recordWatch(userId: string, postId: string, durationMs?: number) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException('Reel not found');
    await this.prisma.reelWatch.create({
      data: {
        userId,
        postId,
        durationMs: durationMs ?? null,
      },
    });
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
    });
    const limit = settings?.reelsFocusLimit;
    let focusStop = false;
    if (limit && limit > 0) {
      const since = new Date(Date.now() - 60 * 60 * 1000);
      const count = await this.prisma.reelWatch.count({
        where: { userId, watchedAt: { gte: since } },
      });
      focusStop = count >= limit;
    }
    return { ok: true as const, focusStop };
  }

  async history(userId: string) {
    const rows = await this.prisma.reelWatch.findMany({
      where: { userId },
      orderBy: { watchedAt: 'desc' },
      take: 100,
      distinct: ['postId'],
      include: {
        post: {
          select: {
            id: true,
            imageUrl: true,
            mediaType: true,
            aspectRatio: true,
            caption: true,
            createdAt: true,
            userId: true,
            archivedAt: true,
            isReel: true,
            user: { select: authorSelect },
          },
        },
      },
    });
    const posts = rows.map((r) => r.post).filter((p) => !p.archivedAt);
    return this.posts.enrichPostsPublic(userId, posts);
  }

  async clearHistory(userId: string) {
    const result = await this.prisma.reelWatch.deleteMany({ where: { userId } });
    return { cleared: result.count };
  }

  private async listReels(
    viewerId: string,
    opts: { cursor?: string; limit?: number; mode: 'foryou' | 'following' },
  ) {
    const limit = Math.min(30, Math.max(1, Math.floor(Number(opts.limit) || 12)));
    const following = await this.prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    });
    const followingIds = following.map((f) => f.followingId);

    const blocked = await this.prisma.block.findMany({
      where: {
        OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
      },
    });
    const blockedIds = new Set<string>();
    for (const b of blocked) {
      blockedIds.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
    }

    const authorFilter =
      opts.mode === 'following'
        ? { in: followingIds.filter((id) => !blockedIds.has(id)) }
        : { notIn: [...blockedIds, viewerId] };

    const cursorPost = opts.cursor
      ? await this.prisma.post.findUnique({
          where: { id: opts.cursor },
          select: { id: true, createdAt: true },
        })
      : null;

    const rows = await this.prisma.post.findMany({
      where: {
        isReel: true,
        archivedAt: null,
        scheduledAt: null,
        userId: authorFilter,
        // "following" only contains followed authors; For You is strangers.
        ...(opts.mode === 'following' ? {} : { followersOnly: false }),
        user: {
          status: UserStatus.ACTIVE,
          ...(opts.mode === 'foryou' ? { isPrivate: false } : {}),
        },
        ...(cursorPost
          ? {
              OR: [
                { createdAt: { lt: cursorPost.createdAt } },
                {
                  createdAt: cursorPost.createdAt,
                  id: { lt: cursorPost.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      // One extra row tells us whether another page exists.
      take: limit + 1,
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        audioTitle: true,
        audioUrl: true,
        remixOfId: true,
        user: { select: authorSelect },
        _count: { select: { likes: true, comments: true } },
      },
    });

    // Page = a recency window of `limit` reels. The cursor is the oldest row
    // of that window (createdAt/id order), so paging never skips or repeats
    // reels. For You then ranks by engagement *within* the window — sorting
    // the whole fetch and cursoring on the last ranked item used to jump
    // around in time and drop/duplicate reels.
    const hasMore = rows.length > limit;
    const window = rows.slice(0, limit);
    const nextCursor = hasMore ? (window[window.length - 1]?.id ?? null) : null;

    let page = window;
    if (opts.mode === 'foryou') {
      page = [...window].sort((a, b) => {
        const sa = a._count.likes * 2 + a._count.comments * 3;
        const sb = b._count.likes * 2 + b._count.comments * 3;
        if (sb !== sa) return sb - sa;
        return b.createdAt.getTime() - a.createdAt.getTime();
      });
    }

    const items = await this.posts.enrichPostsPublic(viewerId, page);
    return {
      items,
      nextCursor,
      mode: opts.mode,
    };
  }
}
