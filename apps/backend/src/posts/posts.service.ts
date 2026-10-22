import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AudienceOption,
  FeedFeedbackType,
  MediaKind,
  NotificationType,
  Prisma,
  UserStatus,
} from '@prisma/client';
import { MemoryCacheService } from '../common/cache/memory-cache.service';
import {
  passesAudience,
  type AudienceOption as PrivacyAudience,
} from '../common/privacy/privacy-policy';
import { ModerationService } from '../moderation/moderation.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PostsPollsService } from './posts-polls.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCommentDto } from './dto/create-comment.dto';
import type { CreatePostDto } from './dto/create-post.dto';
import type { UpdatePostDto } from './dto/update-post.dto';
import { rankFeedPosts } from './feed-ranker';
import { extractHashtagNames } from './hashtags';
import { PostsLibraryService } from './posts-library.service';

const authorSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

type Author = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export type CommentTreeNode = {
  id: string;
  text: string;
  createdAt: Date;
  parentId: string | null;
  author: Author;
  isOwn: boolean;
  likesCount: number;
  likedByViewer: boolean;
  /** Pinned by the post author (top-level only). */
  isPinned?: boolean;
  replies: CommentTreeNode[];
};

type PostRow = {
  id: string;
  imageUrl: string;
  mediaType?: MediaKind;
  caption: string | null;
  altText?: string | null;
  location?: string | null;
  createdAt: Date;
  userId?: string;
  archivedAt?: Date | null;
  isReel?: boolean;
  audioTitle?: string | null;
  audioUrl?: string | null;
  aspectRatio?: number | null;
  remixOfId?: string | null;
  distributionDial?: string | null;
  pinnedAt?: Date | null;
  scheduledAt?: Date | null;
  isTrialReel?: boolean;
  captionsUrl?: string | null;
  templateId?: string | null;
  followersOnly?: boolean;
  user: Author;
};

function inferMediaType(
  imageUrl: string,
  mediaType?: MediaKind | null,
): MediaKind {
  if (mediaType === MediaKind.VIDEO || mediaType === MediaKind.IMAGE) {
    return mediaType;
  }
  // Cloudinary video delivery paths, or common video extensions
  if (
    /\/video\/upload\//i.test(imageUrl) ||
    /\.(mp4|webm|mov|m4v)(\?|$)/i.test(imageUrl)
  ) {
    return MediaKind.VIDEO;
  }
  return MediaKind.IMAGE;
}

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly cache: MemoryCacheService,
    private readonly library: PostsLibraryService,
    private readonly moderation: ModerationService,
    private readonly polls: PostsPollsService,
  ) {}

  async create(userId: string, dto: CreatePostDto) {
    const urls = (
      dto.mediaUrls?.length
        ? dto.mediaUrls
        : dto.imageUrl
          ? [dto.imageUrl]
          : []
    )
      .map((u) => u.trim())
      .filter(Boolean);

    if (!urls.length) {
      throw new BadRequestException('imageUrl or mediaUrls required');
    }
    if (urls.length > 10) {
      throw new BadRequestException('At most 10 media items per post');
    }

    const coverUrl = urls[0]!;
    const coverType = inferMediaType(coverUrl, dto.mediaType ?? null);

    const caption = dto.caption?.trim() || null;
    const altText = dto.altText?.trim() || null;
    const location = dto.location?.trim() || null;
    const isReel = Boolean(dto.isReel);
    const alsoOnFeed = dto.alsoOnFeed !== false;
    let remixOfId: string | null = null;
    if (dto.remixOfId) {
      const src = await this.prisma.post.findUnique({
        where: { id: dto.remixOfId },
        select: { id: true, userId: true, user: { select: { settings: { select: { allowRemixes: true } } } } },
      });
      if (!src) throw new BadRequestException('remixOfId not found');
      if (src.userId !== userId) {
        await this.requireVisiblePost(userId, src.id);
        if (src.user.settings?.allowRemixes === false) {
          throw new ForbiddenException('This creator has turned off remixes');
        }
      }
      remixOfId = src.id;
    }
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && scheduledAt.getTime() < Date.now() - 60_000) {
      throw new BadRequestException('scheduledAt must be in the future');
    }
    const dial =
      dto.distributionDial === 'REACH_NEW' ? 'REACH_NEW' : 'NOTIFY_FOLLOWERS';
    const poll = this.polls.normalize(dto.poll);

    const post = await this.prisma.post.create({
      data: {
        userId,
        imageUrl: coverUrl,
        mediaType: isReel ? MediaKind.VIDEO : coverType,
        caption,
        altText,
        location,
        isReel,
        alsoOnFeed: isReel ? alsoOnFeed : true,
        audioTitle: dto.audioTitle?.trim() || null,
        audioUrl: dto.audioUrl?.trim() || null,
        followersOnly: Boolean(dto.followersOnly),
        aspectRatio:
          typeof dto.aspectRatio === 'number' && Number.isFinite(dto.aspectRatio)
            ? Math.round(Math.min(10, Math.max(0.1, dto.aspectRatio)) * 10000) /
              10000
            : null,
        remixOfId,
        scheduledAt,
        publishedAt: scheduledAt ? null : new Date(),
        distributionDial: dial,
        isTrialReel: Boolean(dto.isTrialReel) && isReel,
        captionsUrl: dto.captionsUrl?.trim() || null,
        templateId: dto.templateId?.trim() || null,
        ...(poll ? { poll } : {}),
        media: {
          create: urls.map((url, sortOrder) => ({
            url,
            mediaType: inferMediaType(url, sortOrder === 0 ? coverType : null),
            sortOrder,
          })),
        },
      },
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        audioTitle: true,
        audioUrl: true,
        remixOfId: true,
        pinnedAt: true,
        scheduledAt: true,
        isTrialReel: true,
        followersOnly: true,
        user: { select: authorSelect },
      },
    });
    await this.syncHashtags(post.id, caption);
    if (dto.taggedUsernames !== undefined) {
      await this.syncUserTags(userId, post.id, dto.taggedUsernames);
    }
    if (dto.collabUsernames?.length) {
      await this.inviteCollabs(userId, post.id, dto.collabUsernames);
    }
    await this.library.clearDraft(userId);
    this.cache.invalidate(`explore:`);
    const [enriched] = await this.enrichPosts(userId, [post]);
    return enriched;
  }

  async update(userId: string, postId: string, dto: UpdatePostDto) {
    const existing = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, userId: true },
    });
    if (!existing) throw new NotFoundException('Post not found');
    if (existing.userId !== userId) {
      throw new ForbiddenException('Not your post');
    }

    const data: {
      caption?: string | null;
      altText?: string | null;
      location?: string | null;
    } = {};
    if (dto.caption !== undefined) {
      data.caption = dto.caption.trim() || null;
    }
    if (dto.altText !== undefined) {
      data.altText =
        dto.altText === null ? null : dto.altText.trim() || null;
    }
    if (dto.location !== undefined) {
      data.location =
        dto.location === null ? null : dto.location.trim() || null;
    }
    if (!Object.keys(data).length) {
      throw new BadRequestException('Nothing to update');
    }

    const post = await this.prisma.post.update({
      where: { id: postId },
      data,
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        user: { select: authorSelect },
      },
    });
    if (dto.caption !== undefined) {
      await this.syncHashtags(post.id, post.caption);
    }
    if (dto.taggedUsernames !== undefined) {
      await this.syncUserTags(userId, post.id, dto.taggedUsernames);
    }
    this.cache.invalidate(`explore:`);
    const [enriched] = await this.enrichPosts(userId, [post]);
    return enriched;
  }

  /**
   * Home feed: own posts + following (and optional suggested public).
   * Modes: FOLLOWING | FAVORITES | LATEST | SUGGESTED (Z4).
   */
  async feed(
    viewerId: string,
    opts?: { cursor?: string; limit?: number; mode?: string },
  ) {
    const limit = opts?.limit ?? 20;
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId: viewerId },
    });
    let mode = (
      opts?.mode ||
      settings?.feedMode ||
      'FOLLOWING'
    ).toUpperCase();
    if (
      mode === 'SUGGESTED' &&
      settings &&
      settings.suggestedFeedEnabled === false
    ) {
      mode = 'FOLLOWING';
    }
    if (
      !['FOLLOWING', 'FAVORITES', 'LATEST', 'SUGGESTED'].includes(mode)
    ) {
      mode = 'FOLLOWING';
    }

    const [following, muted, blocked, favorites, feedback] =
      await Promise.all([
        this.prisma.follow.findMany({
          where: { followerId: viewerId },
          select: { followingId: true },
        }),
        this.prisma.mutedUser.findMany({
          where: { muterId: viewerId, mutePosts: true },
          select: { mutedId: true },
        }),
        this.prisma.block.findMany({
          where: {
            OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
          },
          select: { blockerId: true, blockedId: true },
        }),
        this.prisma.favorite.findMany({
          where: { ownerId: viewerId },
          select: { friendId: true },
        }),
        this.prisma.feedFeedback.findMany({
          where: {
            userId: viewerId,
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          select: { postId: true, authorId: true, type: true },
        }),
      ]);

    const mutedIds = new Set(muted.map((m) => m.mutedId));
    const blockedIds = new Set<string>();
    for (const row of blocked) {
      blockedIds.add(
        row.blockerId === viewerId ? row.blockedId : row.blockerId,
      );
    }
    const favoriteIds = new Set(favorites.map((f) => f.friendId));
    const mutedAuthorIds = new Set(
      feedback.filter((f) => f.authorId).map((f) => f.authorId!),
    );
    for (const id of mutedIds) mutedAuthorIds.add(id);
    const excludedPostIds = new Set(
      feedback.filter((f) => f.postId).map((f) => f.postId!),
    );

    let authorIds = [
      viewerId,
      ...following
        .map((f) => f.followingId)
        .filter((id) => !blockedIds.has(id)),
    ];

    if (mode === 'SUGGESTED') {
      const publicAuthors = await this.prisma.user.findMany({
        where: {
          status: UserStatus.ACTIVE,
          isPrivate: false,
          id: { notIn: [...blockedIds, viewerId] },
        },
        select: { id: true },
        take: 200,
        orderBy: { createdAt: 'desc' },
      });
      authorIds = [
        ...new Set([
          ...authorIds,
          ...publicAuthors.map((u) => u.id),
        ]),
      ];
    }

    const cursorPost = opts?.cursor
      ? await this.prisma.post.findUnique({
          where: { id: opts.cursor },
          select: { id: true, createdAt: true },
        })
      : null;

    // Fetch a wider window then rank/filter for better Favorites/Suggested UX
    const fetchTake = Math.min(80, Math.max(limit * 3, limit + 1));
    const followingIds = following.map((f) => f.followingId);
    const collabAuthorIds = authorIds.filter((id) => id !== viewerId);
    const rows = await this.prisma.post.findMany({
      where: {
        archivedAt: null,
        scheduledAt: null,
        OR: [{ isReel: false }, { alsoOnFeed: true }],
        // Trial Reels: hidden from existing followers (Wave 10)
        AND: [
          {
            OR: [
              { userId: { in: authorIds } },
              // Collab posts reach the co-author's followers too.
              ...(collabAuthorIds.length
                ? [
                    {
                      followersOnly: false,
                      userId: { notIn: [...blockedIds] },
                      user: { isPrivate: false },
                      collabs: {
                        some: {
                          userId: { in: collabAuthorIds },
                          status: 'ACCEPTED',
                        },
                      },
                    },
                  ]
                : []),
            ],
          },
          {
            OR: [
              { isTrialReel: false },
              { userId: viewerId },
              { userId: { notIn: followingIds } },
            ],
          },
          this.audienceWhere(viewerId, followingIds),
          // Cursor lives in AND so it can't overwrite the reel OR above.
          ...(cursorPost
            ? [
                {
                  OR: [
                    { createdAt: { lt: cursorPost.createdAt } },
                    {
                      createdAt: cursorPost.createdAt,
                      id: { lt: cursorPost.id },
                    },
                  ],
                },
              ]
            : []),
        ],
        user: { status: UserStatus.ACTIVE },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: fetchTake,
      select: {
        id: true,
        followersOnly: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        audioTitle: true,
        audioUrl: true,
        remixOfId: true,
        distributionDial: true,
        user: { select: authorSelect },
      },
    });

    const enriched = await this.enrichPosts(viewerId, rows, { favoriteIds });
    const ranked = rankFeedPosts(
      enriched.map((p) => ({
        ...p,
        userId: p.author?.id ?? '',
        createdAt: new Date(p.createdAt as unknown as string),
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
        authorId: p.author?.id,
      })),
      {
        mode: mode as 'FOLLOWING' | 'FAVORITES' | 'LATEST' | 'SUGGESTED',
        favoriteIds,
        mutedAuthorIds,
        excludedPostIds,
      },
    );

    const page = ranked.slice(0, limit);
    const hasMore = ranked.length > limit || rows.length >= fetchTake;
    const items = page.map((p) => ({
      ...enriched.find((e) => e.id === p.id)!,
      fromFavorite: p.fromFavorite,
      rankReason: p.rankReason,
    }));

    const caughtUp =
      !opts?.cursor &&
      mode === 'FOLLOWING' &&
      items.length > 0 &&
      items.length < limit;

    return {
      items,
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
      mode,
      caughtUp,
    };
  }

  async submitFeedFeedback(
    userId: string,
    dto: {
      type: FeedFeedbackType;
      postId?: string;
      authorId?: string;
      topic?: string;
    },
  ) {
    let authorId = dto.authorId ?? null;
    if (!authorId && dto.postId) {
      const post = await this.prisma.post.findUnique({
        where: { id: dto.postId },
        select: { userId: true },
      });
      authorId = post?.userId ?? null;
    }
    await this.prisma.feedFeedback.create({
      data: {
        userId,
        type: dto.type,
        postId: dto.postId ?? null,
        authorId,
        topic: dto.topic?.trim() || null,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    return { ok: true as const };
  }

  async bulkArchive(userId: string, postIds: string[]) {
    const ids = [...new Set(postIds)].slice(0, 50);
    const result = await this.prisma.post.updateMany({
      where: { userId, id: { in: ids }, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    this.cache.invalidate(`explore:`);
    return { archived: result.count };
  }

  /**
   * Explore: recent posts from public accounts (not muted/blocked).
   * First page is cached briefly per viewer.
   */
  async explore(viewerId: string, opts?: { cursor?: string; limit?: number }) {
    const limit = opts?.limit ?? 20;
    if (!opts?.cursor) {
      return this.cache.getOrSet(`explore:${viewerId}:${limit}`, 30_000, () =>
        this.exploreUncached(viewerId, { limit }),
      );
    }
    return this.exploreUncached(viewerId, opts);
  }

  private async exploreUncached(
    viewerId: string,
    opts?: { cursor?: string; limit?: number },
  ) {
    const limit = opts?.limit ?? 20;

    const [muted, blocked] = await Promise.all([
      this.prisma.mutedUser.findMany({
        where: { muterId: viewerId, mutePosts: true },
        select: { mutedId: true },
      }),
      this.prisma.block.findMany({
        where: {
          OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
        },
        select: { blockerId: true, blockedId: true },
      }),
    ]);

    const excluded = new Set<string>([viewerId]);
    for (const m of muted) excluded.add(m.mutedId);
    for (const row of blocked) {
      excluded.add(
        row.blockerId === viewerId ? row.blockedId : row.blockerId,
      );
    }

    const cursorPost = opts?.cursor
      ? await this.prisma.post.findUnique({
          where: { id: opts.cursor },
          select: { id: true, createdAt: true },
        })
      : null;

    // Interest heuristic: pull a wider recent window, score by engagement,
    // then page chronologically-stable ids after ranking.
    const rows = await this.prisma.post.findMany({
      where: {
        archivedAt: null,
        followersOnly: false,
        userId: { notIn: [...excluded] },
        user: {
          status: UserStatus.ACTIVE,
          isPrivate: false,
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
      take: Math.min(60, limit * 3),
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        user: { select: authorSelect },
        _count: { select: { likes: true, comments: true } },
      },
    });

    const scored = [...rows].sort((a, b) => {
      const scoreA = a._count.likes * 2 + a._count.comments * 3;
      const scoreB = b._count.likes * 2 + b._count.comments * 3;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    const hasMore = scored.length > limit;
    const page = hasMore ? scored.slice(0, limit) : scored;
    return {
      items: await this.enrichPosts(viewerId, page),
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  /**
   * Posts a user is tagged in (profile "Tagged" tab). Same profile access
   * rules as the grid, and each post must also be visible to the viewer:
   * no blocked authors, and private authors only if followed (or own).
   */
  async listTaggedByUsername(username: string, viewerId: string) {
    const user = await this.assertProfileViewable(username, viewerId);
    const visible = await this.visiblePostsWhere(viewerId);
    const rows = await this.prisma.post.findMany({
      where: {
        userTags: { some: { userId: user.id } },
        ...visible,
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        pinnedAt: true,
        user: { select: authorSelect },
      },
    });
    return this.enrichPosts(viewerId, rows);
  }

  /** Hashtags whose name starts with `q` (Search → Tags), busiest first. */
  async searchHashtags(q: string) {
    const term = q.trim().replace(/^#+/, '').toLowerCase();
    if (!term) return [];
    const rows = await this.prisma.hashtag.findMany({
      where: { name: { startsWith: term } },
      orderBy: { posts: { _count: 'desc' } },
      take: 20,
      select: { name: true, _count: { select: { posts: true } } },
    });
    return rows.map((r) => ({ name: r.name, postCount: r._count.posts }));
  }

  /** Caption search for Search → Posts, respecting privacy and blocks. */
  async searchPosts(viewerId: string, q: string) {
    const term = q.trim();
    if (term.length < 2) return [];
    const visible = await this.visiblePostsWhere(viewerId);
    const rows = await this.prisma.post.findMany({
      where: {
        caption: { contains: term.slice(0, 80), mode: 'insensitive' },
        ...visible,
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        pinnedAt: true,
        user: { select: authorSelect },
      },
    });
    return this.enrichPosts(viewerId, rows);
  }

  /**
   * Posts a viewer may see in grids/search: live (not archived/scheduled),
   * author active, no block either way, private authors only if followed.
   */
  private async visiblePostsWhere(viewerId: string) {
    const [following, blocks] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      }),
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
    ]);
    const followingIds = following.map((f) => f.followingId);
    const blockedIds = blocks.map((b) =>
      b.blockerId === viewerId ? b.blockedId : b.blockerId,
    );
    return {
      archivedAt: null,
      scheduledAt: null,
      userId: { notIn: blockedIds },
      user: {
        status: UserStatus.ACTIVE,
        OR: [
          { isPrivate: false },
          { id: { in: [...followingIds, viewerId] } },
        ],
      },
      AND: [this.audienceWhere(viewerId, followingIds)],
    } satisfies Prisma.PostWhereInput;
  }

  /** Followers-only posts: visible to the author and their followers only. */
  private audienceWhere(
    viewerId: string,
    followingIds: string[],
  ): Prisma.PostWhereInput {
    return {
      OR: [
        { followersOnly: false },
        { userId: viewerId },
        { userId: { in: followingIds } },
      ],
    };
  }

  /** Shared profile gate: exists, active, not blocked, private ⇒ followed. */
  private async assertProfileViewable(username: string, viewerId: string) {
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
    if (blocked) throw new NotFoundException('User not found');
    if (user.isPrivate && viewerId !== user.id) {
      const follow = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: { followerId: viewerId, followingId: user.id },
        },
      });
      if (!follow) {
        throw new ForbiddenException(
          'This account is private. Follow to see their posts.',
        );
      }
    }
    return user;
  }

  async listByUsername(username: string, viewerId: string) {
    const user = await this.assertProfileViewable(username, viewerId);
    const isOwn = viewerId === user.id;
    const follows =
      !isOwn &&
      Boolean(
        await this.prisma.follow.findUnique({
          where: {
            followerId_followingId: { followerId: viewerId, followingId: user.id },
          },
          select: { followerId: true },
        }),
      );

    const rows = await this.prisma.post.findMany({
      where: {
        archivedAt: null,
        OR: [
          {
            userId: user.id,
            ...(isOwn ? {} : { scheduledAt: null }),
            ...(isOwn || follows ? {} : { followersOnly: false }),
          },
          // Accepted collab posts show on the co-author's grid too. Only
          // public-audience posts from public authors, so the host's own
          // audience rules are never widened.
          {
            scheduledAt: null,
            followersOnly: false,
            user: { isPrivate: false, status: UserStatus.ACTIVE },
            collabs: { some: { userId: user.id, status: 'ACCEPTED' } },
          },
        ],
      },
      orderBy: [{ pinnedAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        followersOnly: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        pinnedAt: true,
        scheduledAt: true,
        user: { select: authorSelect },
      },
    });

    return this.enrichPosts(viewerId, rows);
  }

  async listArchived(userId: string) {
    const rows = await this.prisma.post.findMany({
      where: { userId, archivedAt: { not: null } },
      orderBy: { archivedAt: 'desc' },
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        user: { select: authorSelect },
      },
    });
    return this.enrichPosts(userId, rows);
  }

  async listSaved(
    userId: string,
    opts?: { collectionId?: string | null },
  ) {
    const rows = await this.prisma.savedPost.findMany({
      where: {
        userId,
        post: { archivedAt: null },
        ...(opts?.collectionId !== undefined
          ? { collectionId: opts.collectionId }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        post: {
          select: {
            id: true,
            imageUrl: true,
            mediaType: true,
            aspectRatio: true,
            caption: true,
            altText: true,
            createdAt: true,
            userId: true,
            archivedAt: true,
            user: { select: authorSelect },
          },
        },
      },
    });

    const posts = rows.map((r) => r.post);
    const visible: typeof posts = [];
    for (const p of posts) {
      try {
        await this.requireVisiblePost(userId, p.id);
        visible.push(p);
      } catch {
        // skip inaccessible
      }
    }
    return this.enrichPosts(userId, visible);
  }

  async savePost(
    userId: string,
    postId: string,
    collectionId?: string | null,
  ) {
    await this.requireVisiblePost(userId, postId);
    const resolved =
      collectionId === undefined
        ? undefined
        : await this.library.resolveCollectionId(userId, collectionId);
    await this.prisma.savedPost.upsert({
      where: { userId_postId: { userId, postId } },
      create: {
        userId,
        postId,
        collectionId: resolved ?? null,
      },
      update:
        resolved !== undefined ? { collectionId: resolved } : {},
    });
    return { saved: true as const, collectionId: resolved ?? null };
  }

  async moveSavedPost(
    userId: string,
    postId: string,
    collectionId?: string | null,
  ) {
    const existing = await this.prisma.savedPost.findUnique({
      where: { userId_postId: { userId, postId } },
    });
    if (!existing) throw new NotFoundException('Saved post not found');
    const resolved = await this.library.resolveCollectionId(
      userId,
      collectionId ?? null,
    );
    await this.prisma.savedPost.update({
      where: { userId_postId: { userId, postId } },
      data: { collectionId: resolved },
    });
    return { saved: true as const, collectionId: resolved };
  }

  async unsavePost(userId: string, postId: string) {
    await this.prisma.savedPost.deleteMany({ where: { userId, postId } });
    return { saved: false as const };
  }

  async archivePost(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, userId },
    });
    if (!post) throw new NotFoundException('Post not found');
    await this.prisma.post.update({
      where: { id: postId },
      data: { archivedAt: new Date() },
    });
    return { archived: true as const };
  }

  async unarchivePost(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, userId },
    });
    if (!post) throw new NotFoundException('Post not found');
    await this.prisma.post.update({
      where: { id: postId },
      data: { archivedAt: null },
    });
    return { archived: false as const };
  }

  async getById(viewerId: string, postId: string) {
    const post = await this.requireVisiblePost(viewerId, postId);
    // Detail view needs the same fields the feed returns (music, reel flags,
    // aspect ratio…); the visibility check only selects the minimum.
    const extra = await this.prisma.post.findUnique({
      where: { id: post.id },
      select: {
        location: true,
        isReel: true,
        audioTitle: true,
        audioUrl: true,
        remixOfId: true,
        distributionDial: true,
        pinnedAt: true,
        isTrialReel: true,
        captionsUrl: true,
        templateId: true,
        followersOnly: true,
      },
    });
    const [enriched] = await this.enrichPosts(viewerId, [
      {
        id: post.id,
        imageUrl: post.imageUrl,
        mediaType: post.mediaType,
        aspectRatio: post.aspectRatio,
        caption: post.caption,
        altText: post.altText,
        createdAt: post.createdAt,
        userId: post.userId,
        archivedAt: post.archivedAt,
        ...(extra ?? {}),
        user: {
          id: post.user.id,
          username: post.user.username,
          fullName: post.user.fullName,
          avatarUrl: post.user.avatarUrl,
        },
      },
    ]);
    return enriched;
  }

  async remove(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, userId },
    });
    if (!post) throw new NotFoundException('Post not found');
    await this.prisma.post.delete({ where: { id: postId } });
    return { success: true as const };
  }

  async like(viewerId: string, postId: string) {
    const post = await this.requireVisiblePost(viewerId, postId);
    const existing = await this.prisma.like.findUnique({
      where: { userId_postId: { userId: viewerId, postId } },
    });
    if (!existing) {
      await this.prisma.like.create({
        data: { userId: viewerId, postId },
      });
      void this.notifications.notifyLike({
        recipientId: post.userId,
        actorId: viewerId,
        target: 'post',
        postId,
      });
    }
    const likesCount = await this.prisma.like.count({ where: { postId } });
    return { liked: true as const, likesCount };
  }

  async unlike(viewerId: string, postId: string) {
    await this.requireVisiblePost(viewerId, postId);
    await this.prisma.like.deleteMany({
      where: { userId: viewerId, postId },
    });
    const likesCount = await this.prisma.like.count({ where: { postId } });
    return { liked: false as const, likesCount };
  }

  async listLikers(viewerId: string, postId: string) {
    await this.requireVisiblePost(viewerId, postId);
    const rows = await this.prisma.like.findMany({
      where: { postId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
    });
    return {
      count: rows.length,
      items: rows.map((r) => ({
        ...r.user,
        likedAt: r.createdAt,
      })),
    };
  }

  async listComments(
    viewerId: string,
    postId: string,
  ): Promise<CommentTreeNode[]> {
    const post = await this.requireVisiblePost(viewerId, postId);
    const rows = await this.prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        text: true,
        createdAt: true,
        userId: true,
        parentId: true,
        user: { select: authorSelect },
        _count: { select: { likes: true } },
        likes: {
          where: { userId: viewerId },
          select: { id: true },
          take: 1,
        },
      },
    });

    // Restrict: comments from users the post owner restricted are only visible
    // to the owner and the commenter (IG-like).
    let restrictedIds = new Set<string>();
    if (post.userId !== viewerId) {
      const restricted = await this.prisma.restrictedUser.findMany({
        where: { ownerId: post.userId },
        select: { restrictedId: true },
      });
      restrictedIds = new Set(restricted.map((r) => r.restrictedId));
    }

    const visible = rows.filter(
      (c) =>
        !restrictedIds.has(c.userId) ||
        c.userId === viewerId ||
        post.userId === viewerId,
    );

    const byId = new Map<string, CommentTreeNode>();
    for (const c of visible) {
      byId.set(c.id, {
        id: c.id,
        text: c.text,
        createdAt: c.createdAt,
        parentId: c.parentId,
        author: c.user,
        isOwn: c.userId === viewerId,
        likesCount: c._count.likes,
        likedByViewer: c.likes.length > 0,
        replies: [],
      });
    }

    const roots: CommentTreeNode[] = [];
    for (const node of byId.values()) {
      if (node.parentId && byId.has(node.parentId)) {
        byId.get(node.parentId)!.replies.push(node);
      } else {
        // Orphaned replies (parent filtered by Restrict) surface as roots
        roots.push(node);
      }
    }
    const pin = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { pinnedCommentId: true },
    });
    const pinnedId = pin?.pinnedCommentId ?? null;
    if (pinnedId) {
      const idx = roots.findIndex((r) => r.id === pinnedId);
      if (idx >= 0) {
        const [pinned] = roots.splice(idx, 1);
        pinned.isPinned = true;
        roots.unshift(pinned);
      }
    }
    return roots;
  }

  /** Post author pins (or, with commentId=null, unpins) a top-level comment. */
  async setPinnedComment(
    viewerId: string,
    postId: string,
    commentId: string | null,
  ) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { userId: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.userId !== viewerId) {
      throw new ForbiddenException('Only the author can pin comments');
    }
    if (commentId) {
      const c = await this.prisma.comment.findUnique({
        where: { id: commentId },
        select: { postId: true, parentId: true },
      });
      if (!c || c.postId !== postId) throw new NotFoundException('Comment not found');
      if (c.parentId) throw new BadRequestException('Only top-level comments can be pinned');
    }
    await this.prisma.post.update({
      where: { id: postId },
      data: { pinnedCommentId: commentId },
    });
    return { pinnedCommentId: commentId };
  }

  async listByHashtag(
    viewerId: string,
    rawName: string,
    opts?: { cursor?: string; limit?: number },
  ) {
    const name = rawName.replace(/^#/, '').toLowerCase().trim();
    if (!name) throw new BadRequestException('Invalid hashtag');
    const limit = opts?.limit ?? 20;

    const tag = await this.prisma.hashtag.findUnique({ where: { name } });
    if (!tag) {
      return { name, items: [], nextCursor: null as string | null };
    }

    const cursorPost = opts?.cursor
      ? await this.prisma.post.findUnique({
          where: { id: opts.cursor },
          select: { id: true, createdAt: true },
        })
      : null;

    const links = await this.prisma.postHashtag.findMany({
      where: {
        hashtagId: tag.id,
        post: {
          archivedAt: null,
          followersOnly: false,
          user: { status: UserStatus.ACTIVE, isPrivate: false },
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
      },
      orderBy: [{ createdAt: 'desc' }],
      take: limit + 1,
      select: {
        post: {
          select: {
            id: true,
            imageUrl: true,
            mediaType: true,
            aspectRatio: true,
            caption: true,
            altText: true,
            createdAt: true,
            userId: true,
            archivedAt: true,
            user: { select: authorSelect },
          },
        },
      },
    });

    const hasMore = links.length > limit;
    const page = hasMore ? links.slice(0, limit) : links;
    const items = await this.enrichPosts(
      viewerId,
      page.map((l) => l.post),
    );
    return {
      name: tag.name,
      items,
      nextCursor: hasMore ? (page[page.length - 1]?.post.id ?? null) : null,
    };
  }

  async listByLocation(
    viewerId: string,
    rawName: string,
    opts?: { cursor?: string; limit?: number },
  ) {
    const name = decodeURIComponent(rawName).trim();
    if (!name) throw new BadRequestException('Invalid place');
    const limit = opts?.limit ?? 20;

    const cursorPost = opts?.cursor
      ? await this.prisma.post.findUnique({
          where: { id: opts.cursor },
          select: { id: true, createdAt: true },
        })
      : null;

    const rows = await this.prisma.post.findMany({
      where: {
        archivedAt: null,
        followersOnly: false,
        location: { equals: name, mode: 'insensitive' },
        user: { status: UserStatus.ACTIVE },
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
      take: limit + 1,
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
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

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const items = await this.enrichPosts(viewerId, page);
    const label = page[0]?.location ?? name;
    return {
      name: label,
      items,
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  async createComment(
    viewerId: string,
    postId: string,
    dto: CreateCommentDto,
  ) {
    const post = await this.requireVisiblePost(viewerId, postId);
    await this.assertCanComment(viewerId, post.userId);

    const text = dto.text.trim();
    if (await this.moderation.textBlockedFor(post.userId, text)) {
      throw new BadRequestException('Comment blocked by author filters');
    }
    if (
      (await this.moderation.isPanicMuted(post.userId)) &&
      !(await this.moderation.isCloseFriendOf(post.userId, viewerId)) &&
      post.userId !== viewerId
    ) {
      throw new ForbiddenException('Author has paused interactions');
    }
    let parentId: string | null = null;
    let parentAuthorId: string | null = null;

    if (dto.parentId) {
      const parent = await this.prisma.comment.findFirst({
        where: { id: dto.parentId, postId },
        select: { id: true, parentId: true, userId: true },
      });
      if (!parent) throw new NotFoundException('Parent comment not found');

      // Cap nesting depth so threads stay usable
      let depth = 1;
      let walkId: string | null = parent.parentId;
      while (walkId) {
        depth += 1;
        if (depth >= 8) {
          throw new BadRequestException('Comment thread is too deep');
        }
        const up = await this.prisma.comment.findFirst({
          where: { id: walkId, postId },
          select: { parentId: true },
        });
        walkId = up?.parentId ?? null;
      }

      parentId = parent.id;
      parentAuthorId = parent.userId;
    }

    const created = await this.prisma.comment.create({
      data: {
        userId: viewerId,
        postId,
        parentId,
        text,
      },
      select: {
        id: true,
        text: true,
        createdAt: true,
        parentId: true,
        user: { select: authorSelect },
      },
    });

    void this.notifications.create({
      recipientId: post.userId,
      actorId: viewerId,
      type: NotificationType.COMMENT,
      postId,
      commentId: created.id,
      preview: text,
    });

    if (
      parentAuthorId &&
      parentAuthorId !== viewerId &&
      parentAuthorId !== post.userId
    ) {
      void this.notifications.create({
        recipientId: parentAuthorId,
        actorId: viewerId,
        type: NotificationType.COMMENT,
        postId,
        commentId: created.id,
        preview: text,
      });
    }

    return {
      id: created.id,
      text: created.text,
      createdAt: created.createdAt,
      parentId: created.parentId,
      author: created.user,
      isOwn: true as const,
      likesCount: 0,
      likedByViewer: false,
      replies: [] as [],
    };
  }

  async likeComment(viewerId: string, postId: string, commentId: string) {
    await this.requireVisiblePost(viewerId, postId);
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, postId },
      select: { id: true, userId: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    const existing = await this.prisma.commentLike.findUnique({
      where: {
        userId_commentId: { userId: viewerId, commentId },
      },
    });
    if (!existing) {
      await this.prisma.commentLike.create({
        data: { userId: viewerId, commentId },
      });
    }
    const likesCount = await this.prisma.commentLike.count({
      where: { commentId },
    });
    return { liked: true as const, likesCount };
  }

  async unlikeComment(viewerId: string, postId: string, commentId: string) {
    await this.requireVisiblePost(viewerId, postId);
    await this.prisma.commentLike.deleteMany({
      where: { userId: viewerId, commentId },
    });
    const likesCount = await this.prisma.commentLike.count({
      where: { commentId },
    });
    return { liked: false as const, likesCount };
  }

  async deleteComment(viewerId: string, postId: string, commentId: string) {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, postId },
      include: { post: { select: { userId: true } } },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    const canDelete =
      comment.userId === viewerId || comment.post.userId === viewerId;
    if (!canDelete) {
      throw new ForbiddenException('You cannot delete this comment');
    }

    await this.prisma.comment.delete({ where: { id: commentId } });
    return { success: true as const };
  }

  private async syncHashtags(postId: string, caption: string | null) {
    const names = extractHashtagNames(caption);
    await this.prisma.postHashtag.deleteMany({ where: { postId } });
    if (!names.length) return;
    for (const name of names) {
      const tag = await this.prisma.hashtag.upsert({
        where: { name },
        create: { name },
        update: {},
        select: { id: true },
      });
      await this.prisma.postHashtag.create({
        data: { postId, hashtagId: tag.id },
      });
    }
  }

  /** Tag people in a post; honors each tagged user’s allowTagsFrom. */
  private async syncUserTags(
    authorId: string,
    postId: string,
    usernames: string[],
  ) {
    const unique = [
      ...new Set(
        usernames
          .map((u) => u.trim().replace(/^@/, '').toLowerCase())
          .filter(Boolean),
      ),
    ].slice(0, 20);

    await this.prisma.postUserTag.deleteMany({ where: { postId } });
    if (!unique.length) return;

    const users = await this.prisma.user.findMany({
      where: {
        username: { in: unique },
        status: UserStatus.ACTIVE,
      },
      select: {
        id: true,
        username: true,
        isPrivate: true,
        settings: { select: { allowTagsFrom: true } },
      },
    });

    for (const target of users) {
      if (target.id === authorId) continue;

      const blocked = await this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: authorId, blockedId: target.id },
            { blockerId: target.id, blockedId: authorId },
          ],
        },
      });
      if (blocked) continue;

      const [authorFollowsTarget, targetFollowsAuthor] = await Promise.all([
        this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: authorId,
              followingId: target.id,
            },
          },
        }),
        this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: target.id,
              followingId: authorId,
            },
          },
        }),
      ]);

      const audience = (target.settings?.allowTagsFrom ??
        AudienceOption.EVERYONE) as PrivacyAudience;
      const allowed = passesAudience(
        {
          viewerId: authorId,
          authorId: target.id,
          isBlocked: false,
          viewerFollowsAuthor: Boolean(authorFollowsTarget),
          authorFollowsViewer: Boolean(targetFollowsAuthor),
          authorIsPrivate: target.isPrivate,
          isCloseFriend: false,
          isRestricted: false,
          mutePosts: false,
          muteStories: false,
        },
        audience,
      );
      if (!allowed) continue;

      await this.prisma.postUserTag.create({
        data: { postId, userId: target.id },
      });
    }
  }

  /** Public wrapper for Reels / Insights modules */
  enrichPostsPublic(
    viewerId: string,
    posts: PostRow[],
    opts?: { favoriteIds?: Set<string> },
  ) {
    return this.enrichPosts(viewerId, posts, opts);
  }

  private async enrichPosts(
    viewerId: string,
    posts: PostRow[],
    opts?: { favoriteIds?: Set<string> },
  ) {
    if (posts.length === 0) return [];

    const postIds = posts.map((p) => p.id);
    const authorIds = [...new Set(posts.map((p) => p.user.id))];

    let favoriteIds = opts?.favoriteIds;
    if (!favoriteIds) {
      const favs = await this.prisma.favorite.findMany({
        where: { ownerId: viewerId, friendId: { in: authorIds } },
        select: { friendId: true },
      });
      favoriteIds = new Set(favs.map((f) => f.friendId));
    }

    const [
      likeCounts,
      commentCounts,
      likedRows,
      savedRows,
      settings,
      tagLinks,
      userTagRows,
      collabRows,
      shownNotes,
      pollMap,
    ] = await Promise.all([
      this.prisma.like.groupBy({
        by: ['postId'],
        where: { postId: { in: postIds } },
        _count: { _all: true },
      }),
      this.prisma.comment.groupBy({
        by: ['postId'],
        where: { postId: { in: postIds } },
        _count: { _all: true },
      }),
      this.prisma.like.findMany({
        where: { userId: viewerId, postId: { in: postIds } },
        select: { postId: true },
      }),
      this.prisma.savedPost.findMany({
        where: { userId: viewerId, postId: { in: postIds } },
        select: { postId: true },
      }),
      this.prisma.userSettings.findMany({
        where: { userId: { in: authorIds } },
        select: { userId: true, hideLikeAndViewCounts: true },
      }),
      this.prisma.postHashtag.findMany({
        where: { postId: { in: postIds } },
        select: {
          postId: true,
          hashtag: { select: { name: true } },
        },
      }),
      this.prisma.postUserTag.findMany({
        where: { postId: { in: postIds } },
        select: {
          postId: true,
          user: { select: authorSelect },
        },
      }),
      this.prisma.postCollab.findMany({
        where: { postId: { in: postIds }, status: 'ACCEPTED' },
        orderBy: { updatedAt: 'asc' },
        select: {
          postId: true,
          user: { select: authorSelect },
        },
      }),      this.prisma.communityNote.findMany({
        where: { postId: { in: postIds }, status: 'SHOWN' },
        orderBy: { helpfulCount: 'desc' },
        select: { id: true, postId: true, text: true, sourceUrl: true, helpfulCount: true },
      }),
      this.polls.summaries(viewerId, postIds),
    ]);

    const noteByPost = new Map<
      string,
      { id: string; text: string; sourceUrl: string | null; helpfulCount: number }
    >();
    for (const n of shownNotes) {
      if (!noteByPost.has(n.postId)) {
        noteByPost.set(n.postId, {
          id: n.id,
          text: n.text,
          sourceUrl: n.sourceUrl,
          helpfulCount: n.helpfulCount,
        });
      }
    }
    const likesMap = new Map(
      likeCounts.map((r) => [r.postId, r._count._all]),
    );
    const commentsMap = new Map(
      commentCounts.map((r) => [r.postId, r._count._all]),
    );
    const likedSet = new Set(likedRows.map((r) => r.postId));
    const savedSet = new Set(savedRows.map((r) => r.postId));
    const hideMap = new Map(
      settings.map((s) => [s.userId, s.hideLikeAndViewCounts]),
    );
    const tagsByPost = new Map<string, string[]>();
    for (const link of tagLinks) {
      const list = tagsByPost.get(link.postId) ?? [];
      list.push(link.hashtag.name);
      tagsByPost.set(link.postId, list);
    }
    const peopleByPost = new Map<string, Author[]>();
    for (const row of userTagRows) {
      const list = peopleByPost.get(row.postId) ?? [];
      list.push(row.user);
      peopleByPost.set(row.postId, list);
    }

    const collabsByPost = new Map<string, Author[]>();
    for (const row of collabRows) {
      const list = collabsByPost.get(row.postId) ?? [];
      list.push(row.user);
      collabsByPost.set(row.postId, list);
    }

    const mediaRows = await this.prisma.postMedia.findMany({
      where: { postId: { in: postIds } },
      orderBy: [{ postId: 'asc' }, { sortOrder: 'asc' }],
      select: {
        postId: true,
        url: true,
        mediaType: true,
        sortOrder: true,
      },
    });
    const mediaByPost = new Map<
      string,
      { url: string; mediaType: MediaKind; sortOrder: number }[]
    >();
    for (const row of mediaRows) {
      const list = mediaByPost.get(row.postId) ?? [];
      list.push({
        url: row.url,
        mediaType: inferMediaType(row.url, row.mediaType),
        sortOrder: row.sortOrder,
      });
      mediaByPost.set(row.postId, list);
    }

    return posts.map((p) => {
      const hideCounts =
        p.user.id !== viewerId && (hideMap.get(p.user.id) ?? false);
      const media =
        mediaByPost.get(p.id) ??
        [
          {
            url: p.imageUrl,
            mediaType: inferMediaType(p.imageUrl, p.mediaType),
            sortOrder: 0,
          },
        ];
      return {
        id: p.id,
        imageUrl: p.imageUrl,
        mediaType: inferMediaType(p.imageUrl, p.mediaType),
        media,
        caption: p.caption,
        altText: p.altText ?? null,
        location: p.location ?? null,
        hashtags: tagsByPost.get(p.id) ?? [],
        taggedUsers: peopleByPost.get(p.id) ?? [],
        createdAt: p.createdAt,
        author: p.user,
        likesCount: hideCounts ? undefined : (likesMap.get(p.id) ?? 0),
        commentsCount: commentsMap.get(p.id) ?? 0,
        likedByViewer: likedSet.has(p.id),
        savedByViewer: savedSet.has(p.id),
        archived: Boolean(p.archivedAt),
        isOwn: p.user.id === viewerId,
        fromFavorite: favoriteIds.has(p.user.id),
        isReel: Boolean(p.isReel),
        audioTitle: p.audioTitle ?? null,
        audioUrl: p.audioUrl ?? null,
        aspectRatio: p.aspectRatio ?? null,
        remixOfId: p.remixOfId ?? null,
        distributionDial: p.distributionDial ?? null,
        pinnedAt: p.pinnedAt?.toISOString?.() ?? p.pinnedAt ?? null,
        // Only the author ever sees a pending schedule.
        scheduledAt:
          p.user.id === viewerId && p.scheduledAt
            ? p.scheduledAt.toISOString()
            : null,
        isTrialReel: Boolean(p.isTrialReel),
        captionsUrl: p.captionsUrl ?? null,
        templateId: p.templateId ?? null,
        followersOnly: Boolean(p.followersOnly),
        collaborators: collabsByPost.get(p.id) ?? [],
        isCollaborator: (collabsByPost.get(p.id) ?? []).some(
          (u) => u.id === viewerId,
        ),
        communityNote: noteByPost.get(p.id) ?? null,
        poll: pollMap.get(p.id) ?? null,
      };
    });
  }

  async setPinned(userId: string, postId: string, pinned: boolean) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, userId: true, pinnedAt: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.userId !== userId) {
      throw new ForbiddenException('Not your post');
    }
    if (pinned) {
      const pinnedCount = await this.prisma.post.count({
        where: { userId, pinnedAt: { not: null }, id: { not: postId } },
      });
      if (pinnedCount >= 3) {
        throw new BadRequestException('You can pin up to 3 posts');
      }
    }
    const updated = await this.prisma.post.update({
      where: { id: postId },
      data: { pinnedAt: pinned ? new Date() : null },
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        pinnedAt: true,
        user: { select: authorSelect },
      },
    });
    const [enriched] = await this.enrichPosts(userId, [updated]);
    return enriched;
  }

  async inviteCollabs(
    authorId: string,
    postId: string,
    usernames: string[],
  ) {
    const names = [
      ...new Set(
        usernames
          .map((u) => u.replace(/^@/, '').toLowerCase().trim())
          .filter(Boolean),
      ),
    ].slice(0, 5);
    if (!names.length) return { invited: 0 };
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { userId: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    if (post.userId !== authorId) {
      throw new ForbiddenException('Only the author can invite collaborators');
    }
    const blocks = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: authorId }, { blockedId: authorId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = new Set(
      blocks.map((b) => (b.blockerId === authorId ? b.blockedId : b.blockerId)),
    );
    const users = await this.prisma.user.findMany({
      where: { username: { in: names }, status: UserStatus.ACTIVE },
      select: { id: true },
    });
    let invited = 0;
    for (const u of users) {
      if (u.id === authorId || blockedIds.has(u.id)) continue;
      const existing = await this.prisma.postCollab.findUnique({
        where: { postId_userId: { postId, userId: u.id } },
        select: { status: true },
      });
      // Don't downgrade an accepted collab back to pending.
      if (existing?.status === 'ACCEPTED') continue;
      await this.prisma.postCollab.upsert({
        where: { postId_userId: { postId, userId: u.id } },
        create: { postId, userId: u.id, status: 'PENDING' },
        update: { status: 'PENDING' },
      });
      invited += 1;
      // Only notify on a fresh invite, not on a repeat of a pending one.
      if (existing?.status !== 'PENDING') {
        void this.notifications
          .create({
            recipientId: u.id,
            actorId: authorId,
            type: NotificationType.COLLAB_INVITE,
            postId,
            link: `/p/${postId}`,
          })
          .catch(() => undefined);
      }
    }
    return { invited };
  }

  async respondCollab(
    userId: string,
    postId: string,
    accept: boolean,
  ) {
    const row = await this.prisma.postCollab.findUnique({
      where: { postId_userId: { postId, userId } },
    });
    if (!row) throw new NotFoundException('Collab invite not found');
    if (row.status === 'ACCEPTED' && accept) return row;
    const updated = await this.prisma.postCollab.update({
      where: { id: row.id },
      data: { status: accept ? 'ACCEPTED' : 'DECLINED' },
    });
    return updated;
  }

  async listCollabInvites(userId: string) {
    return this.prisma.postCollab.findMany({
      where: { userId, status: 'PENDING' },
      include: {
        post: {
          select: {
            id: true,
            imageUrl: true,
            caption: true,
            user: { select: authorSelect },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async followHashtag(userId: string, rawName: string) {
    const name = rawName.replace(/^#/, '').toLowerCase().trim();
    if (!name) throw new BadRequestException('Invalid hashtag');
    const tag = await this.prisma.hashtag.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    await this.prisma.hashtagFollow.upsert({
      where: {
        userId_hashtagId: { userId, hashtagId: tag.id },
      },
      create: { userId, hashtagId: tag.id },
      update: {},
    });
    return { following: true as const, name: tag.name };
  }

  async unfollowHashtag(userId: string, rawName: string) {
    const name = rawName.replace(/^#/, '').toLowerCase().trim();
    const tag = await this.prisma.hashtag.findUnique({ where: { name } });
    if (!tag) return { following: false as const, name };
    await this.prisma.hashtagFollow.deleteMany({
      where: { userId, hashtagId: tag.id },
    });
    return { following: false as const, name };
  }

  async listFollowedHashtags(userId: string) {
    const rows = await this.prisma.hashtagFollow.findMany({
      where: { userId },
      include: { hashtag: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return {
      items: rows.map((r) => ({
        name: r.hashtag.name,
        followedAt: r.createdAt,
      })),
    };
  }

  async hashtagFollowState(userId: string, rawName: string) {
    const name = rawName.replace(/^#/, '').toLowerCase().trim();
    const tag = await this.prisma.hashtag.findUnique({ where: { name } });
    if (!tag) return { name, following: false };
    const row = await this.prisma.hashtagFollow.findUnique({
      where: { userId_hashtagId: { userId, hashtagId: tag.id } },
    });
    return { name, following: Boolean(row) };
  }

  /** Throws unless the viewer may see this post (blocks, private, followers-only). */
  /** Enriched posts for `ids` that the viewer may see, kept in `ids` order. */
  async listVisibleByIds(viewerId: string, ids: string[]) {
    if (!ids.length) return [];
    const where = await this.visiblePostsWhere(viewerId);
    const rows = await this.prisma.post.findMany({
      where: { ...where, id: { in: ids } },
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        location: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        isReel: true,
        audioTitle: true,
        audioUrl: true,
        remixOfId: true,
        distributionDial: true,
        pinnedAt: true,
        isTrialReel: true,
        captionsUrl: true,
        templateId: true,
        followersOnly: true,
        user: { select: authorSelect },
      },
    });
    const enriched = await this.enrichPosts(viewerId, rows);
    const order = new Map(ids.map((id, i) => [id, i]));
    return enriched.sort(
      (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    );
  }

  async assertVisiblePost(viewerId: string, postId: string): Promise<void> {
    await this.requireVisiblePost(viewerId, postId);
  }

  private async requireVisiblePost(viewerId: string, postId: string) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: {
        id: true,
        imageUrl: true,
        mediaType: true,
        aspectRatio: true,
        caption: true,
        altText: true,
        createdAt: true,
        userId: true,
        archivedAt: true,
        followersOnly: true,
        user: {
          select: {
            ...authorSelect,
            status: true,
            isPrivate: true,
          },
        },
      },
    });
    if (!post || post.user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('Post not found');
    }

    if (post.archivedAt && post.userId !== viewerId) {
      throw new NotFoundException('Post not found');
    }

    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: post.userId },
          { blockerId: post.userId, blockedId: viewerId },
        ],
      },
    });
    if (blocked) throw new NotFoundException('Post not found');

    if (
      (post.user.isPrivate || post.followersOnly) &&
      post.userId !== viewerId
    ) {
      const follow = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: post.userId,
          },
        },
      });
      if (!follow) {
        if (!post.user.isPrivate) {
          // Followers-only post on a public account: don't reveal it exists.
          throw new NotFoundException('Post not found');
        }
        throw new ForbiddenException('This account is private');
      }
    }

    return post;
  }

  private async assertCanComment(viewerId: string, authorId: string) {
    if (viewerId === authorId) return;

    const settings = await this.prisma.userSettings.findUnique({
      where: { userId: authorId },
    });
    const allowFrom = settings?.allowCommentsFrom ?? AudienceOption.EVERYONE;
    const limitInteractions = settings?.limitInteractions ?? false;

    if (allowFrom === AudienceOption.OFF) {
      throw new ForbiddenException('Comments are turned off on this post');
    }

    const [viewerFollowsAuthor, authorFollowsViewer] = await Promise.all([
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: authorId,
          },
        },
      }),
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: authorId,
            followingId: viewerId,
          },
        },
      }),
    ]);

    if (limitInteractions && !authorFollowsViewer) {
      throw new ForbiddenException('Comments are limited on this account');
    }

    if (allowFrom === AudienceOption.FOLLOWERS && !viewerFollowsAuthor) {
      throw new ForbiddenException('Only followers can comment');
    }

    if (allowFrom === AudienceOption.FOLLOWING && !authorFollowsViewer) {
      throw new ForbiddenException(
        'Only people this account follows can comment',
      );
    }
  }
}
