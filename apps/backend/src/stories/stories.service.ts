import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaKind, Prisma, UserStatus } from '@prisma/client';
import { MessagesService } from '../messages/messages.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { MediaUploadService } from '../storage/media-upload.service';

const authorSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;
const STORY_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class StoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaUpload: MediaUploadService,
    private readonly messages: MessagesService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(
    userId: string,
    opts: {
      file?: Express.Multer.File;
      imageUrl?: string;
      mediaType?: MediaKind;
      caption?: string;
      closeFriendsOnly?: boolean;
      closeFriendsListId?: string;
      stickers?: unknown;
      ttlHours?: number;
      audioTitle?: string;
      audioUrl?: string;
    },
  ) {
    let imageUrl: string;
    let mediaType: MediaKind;

    if (opts.imageUrl?.trim()) {
      imageUrl = opts.imageUrl.trim();
      mediaType =
        opts.mediaType === MediaKind.VIDEO || opts.mediaType === MediaKind.IMAGE
          ? opts.mediaType
          : /\/video\/upload\//i.test(imageUrl) ||
              /\.(mp4|webm|mov|m4v)(\?|$)/i.test(imageUrl)
            ? MediaKind.VIDEO
            : MediaKind.IMAGE;
    } else {
      const saved = await this.mediaUpload.saveUserMedia({
        userId,
        bucket: 'stories',
        file: opts.file,
        maxImageBytes: MAX_IMAGE,
        maxVideoBytes: MAX_VIDEO,
      });
      imageUrl = saved.path;
      mediaType = saved.mediaType;
    }

    const ttlHours = [12, 24, 48, 168].includes(Number(opts.ttlHours))
      ? Number(opts.ttlHours)
      : 24;
    let closeFriendsListId: string | null = null;
    if (opts.closeFriendsOnly) {
      if (opts.closeFriendsListId) {
        const list = await this.prisma.closeFriendList.findFirst({
          where: { id: opts.closeFriendsListId, ownerId: userId },
        });
        if (!list) throw new BadRequestException('Close Friends list not found');
        closeFriendsListId = list.id;
      } else {
        const list = await this.prisma.closeFriendList.upsert({
          where: {
            ownerId_name: { ownerId: userId, name: 'Close Friends' },
          },
          create: { ownerId: userId, name: 'Close Friends' },
          update: {},
        });
        closeFriendsListId = list.id;
      }
    }

    const audioTitle = opts.audioTitle?.trim();
    const audioUrl = opts.audioUrl?.trim();
    const rawStickers = Array.isArray(opts.stickers) ? opts.stickers : [];
    const { stickers: baseStickers, rootId: addYoursRootId } =
      await this.normalizeAddYours(userId, rawStickers);
    // A client may place its own positioned music sticker; if so, attach the
    // audio to it instead of appending a second (unplaced) music entry.
    const placedMusicIdx = baseStickers.findIndex(
      (s) => (s as { type?: unknown })?.type === 'music',
    );
    const stickerPayload =
      placedMusicIdx >= 0
        ? baseStickers.map((s, i) =>
            i === placedMusicIdx
              ? {
                  ...(s as Record<string, unknown>),
                  ...(audioTitle ? { title: audioTitle } : {}),
                  ...(audioUrl ? { url: audioUrl } : {}),
                }
              : s,
          )
        : [
            ...baseStickers,
            ...(audioTitle
              ? [
                  {
                    type: 'music',
                    title: audioTitle,
                    ...(audioUrl ? { url: audioUrl } : {}),
                  },
                ]
              : []),
          ];
    const captionBase = opts.caption?.trim() || '';
    // Music lives only in the sticker (clients render one chip); don't also
    // bake "♪ title" into the caption or it shows twice.
    const caption = captionBase || null;

    const story = await this.prisma.story.create({
      data: {
        userId,
        imageUrl,
        mediaType,
        caption,
        stickers: stickerPayload as Prisma.InputJsonValue,
        closeFriendsOnly: Boolean(opts.closeFriendsOnly),
        closeFriendsListId,
        ttlHours,
        expiresAt: new Date(Date.now() + ttlHours * 60 * 60 * 1000),
        addYoursRootId,
      },
      include: {
        user: { select: authorSelect },
        likes: { where: { userId }, select: { id: true } },
        _count: { select: { views: true, likes: true } },
      },
    });
    return this.toStoryDto(story, userId, false);
  }

  async resolveUserId(username: string) {
    const u = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: { id: true, status: true },
    });
    if (!u || u.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('User not found');
    }
    return u.id;
  }

  async listHighlights(viewerId: string, profileUserId?: string) {
    const targetId = profileUserId ?? viewerId;
    if (targetId !== viewerId) {
      const author = await this.prisma.user.findUnique({
        where: { id: targetId },
      });
      if (!author || author.status !== UserStatus.ACTIVE) {
        throw new NotFoundException('User not found');
      }
      if (author.isPrivate) {
        const follow = await this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: viewerId,
              followingId: targetId,
            },
          },
        });
        if (!follow) throw new ForbiddenException('This account is private');
      }
      const blocked = await this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: targetId },
            { blockerId: targetId, blockedId: viewerId },
          ],
        },
      });
      if (blocked) throw new NotFoundException('User not found');
    }
    const rows = await this.prisma.storyHighlight.findMany({
      where: { userId: targetId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          take: 1,
        },
        _count: { select: { items: true } },
      },
    });
    return rows.map((h) => ({
      id: h.id,
      title: h.title,
      coverUrl: h.coverUrl ?? h.items[0]?.imageUrl ?? null,
      itemsCount: h._count.items,
      sortOrder: h.sortOrder,
    }));
  }

  async createHighlight(userId: string, title: string) {
    const trimmed = title.trim();
    if (!trimmed) throw new BadRequestException('Title required');
    const count = await this.prisma.storyHighlight.count({
      where: { userId },
    });
    const h = await this.prisma.storyHighlight.create({
      data: {
        userId,
        title: trimmed,
        sortOrder: count,
        updatedAt: new Date(),
      },
    });
    return { id: h.id, title: h.title, coverUrl: null, itemsCount: 0 };
  }

  async addStoryToHighlight(
    userId: string,
    highlightId: string,
    storyId: string,
  ) {
    const highlight = await this.prisma.storyHighlight.findFirst({
      where: { id: highlightId, userId },
    });
    if (!highlight) throw new NotFoundException('Highlight not found');

    const story = await this.prisma.story.findFirst({
      where: { id: storyId, userId },
    });
    if (!story) throw new NotFoundException('Story not found');

    const count = await this.prisma.storyHighlightItem.count({
      where: { highlightId },
    });
    await this.prisma.storyHighlightItem.create({
      data: {
        highlightId,
        storyId: story.id,
        imageUrl: story.imageUrl,
        mediaType: story.mediaType,
        caption: story.caption,
        stickers: story.stickers ?? [],
        sortOrder: count,
      },
    });
    if (!highlight.coverUrl) {
      await this.prisma.storyHighlight.update({
        where: { id: highlightId },
        data: { coverUrl: story.imageUrl, updatedAt: new Date() },
      });
    }
    return { added: true as const };
  }

  async getHighlight(viewerId: string, highlightId: string) {
    const highlight = await this.prisma.storyHighlight.findUnique({
      where: { id: highlightId },
      include: {
        user: { select: authorSelect },
        items: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!highlight) throw new NotFoundException('Highlight not found');

    if (highlight.userId !== viewerId) {
      const author = await this.prisma.user.findUnique({
        where: { id: highlight.userId },
      });
      if (!author || author.status !== UserStatus.ACTIVE) {
        throw new NotFoundException('Highlight not found');
      }
      if (author.isPrivate) {
        const follow = await this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: viewerId,
              followingId: highlight.userId,
            },
          },
        });
        if (!follow) throw new ForbiddenException('This account is private');
      }
      const blocked = await this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: viewerId, blockedId: highlight.userId },
            { blockerId: highlight.userId, blockedId: viewerId },
          ],
        },
      });
      if (blocked) throw new NotFoundException('Highlight not found');
    }

    return {
      id: highlight.id,
      title: highlight.title,
      coverUrl: highlight.coverUrl,
      user: highlight.user,
      items: highlight.items.map((i) => ({
        id: i.id,
        imageUrl: i.imageUrl,
        mediaType: i.mediaType,
        caption: i.caption,
        stickers: i.stickers,
        sortOrder: i.sortOrder,
      })),
    };
  }

  async deleteHighlight(userId: string, highlightId: string) {
    const h = await this.prisma.storyHighlight.findFirst({
      where: { id: highlightId, userId },
    });
    if (!h) throw new NotFoundException('Highlight not found');
    await this.prisma.storyHighlight.delete({ where: { id: highlightId } });
    return { deleted: true as const };
  }

  /** Tray: self + following with active stories (respect mute/block/CF) */
  async tray(viewerId: string) {
    const now = new Date();
    const [following, muted, blocked, closeFriendOf] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      }),
      this.prisma.mutedUser.findMany({
        where: { muterId: viewerId, muteStories: true },
        select: { mutedId: true },
      }),
      this.prisma.block.findMany({
        where: {
          OR: [{ blockerId: viewerId }, { blockedId: viewerId }],
        },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.closeFriend.findMany({
        where: { friendId: viewerId },
        select: { ownerId: true },
      }),
    ]);

    const mutedIds = new Set(muted.map((m) => m.mutedId));
    const blockedIds = new Set<string>();
    for (const row of blocked) {
      blockedIds.add(
        row.blockerId === viewerId ? row.blockedId : row.blockerId,
      );
    }
    const cfOwners = new Set(closeFriendOf.map((c) => c.ownerId));

    const authorIds = [
      viewerId,
      ...following
        .map((f) => f.followingId)
        .filter((id) => !mutedIds.has(id) && !blockedIds.has(id)),
    ];

    const stories = await this.prisma.story.findMany({
      where: {
        userId: { in: authorIds },
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        user: { select: authorSelect },
        views: {
          where: { viewerId },
          select: { id: true },
        },
        likes: {
          where: { userId: viewerId },
          select: { id: true },
        },
        _count: { select: { views: true, likes: true } },
      },
    });

    const visible = stories.filter((s) => {
      if (s.userId === viewerId) return true;
      if (s.closeFriendsOnly && !cfOwners.has(s.userId)) return false;
      return true;
    });

    // Group by user, preserve following order with self first
    const byUser = new Map<
      string,
      {
        user: (typeof visible)[0]['user'];
        items: ReturnType<StoriesService['toStoryDto']>[];
        hasUnseen: boolean;
      }
    >();

    for (const s of visible) {
      const dto = this.toStoryDto(s, viewerId, s.views.length > 0);
      const bucket = byUser.get(s.userId);
      if (!bucket) {
        byUser.set(s.userId, {
          user: s.user,
          items: [dto],
          hasUnseen: !dto.seen,
        });
      } else {
        bucket.items.push(dto);
        if (!dto.seen) bucket.hasUnseen = true;
      }
    }

    await this.attachAddYours(
      viewerId,
      [...byUser.values()].flatMap((b) => b.items),
    );

    const orderedIds = [
      viewerId,
      ...authorIds.filter((id) => id !== viewerId),
    ];
    return orderedIds
      .filter((id) => byUser.has(id))
      .map((id) => byUser.get(id)!);
  }

  async markViewed(viewerId: string, storyId: string) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story || story.expiresAt <= new Date()) {
      throw new NotFoundException('Story not found');
    }
    await this.assertCanView(viewerId, story);

    // Don't count the author viewing their own story
    if (story.userId !== viewerId) {
      await this.prisma.storyView.upsert({
        where: { storyId_viewerId: { storyId, viewerId } },
        create: { storyId, viewerId },
        update: { viewedAt: new Date() },
      });
    }
    return { success: true as const };
  }

  /** Load a live story the viewer may see and its poll sticker at `index`. */
  private async pollSticker(viewerId: string, storyId: string, index: number) {
    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
    });
    if (!story || story.expiresAt <= new Date()) {
      throw new NotFoundException('Story not found');
    }
    await this.assertCanView(viewerId, story);
    const stickers = Array.isArray(story.stickers)
      ? (story.stickers as Array<{ type?: string; options?: unknown[] }>)
      : [];
    const sticker = stickers[index];
    if (!sticker || sticker.type !== 'poll' || !Array.isArray(sticker.options)) {
      throw new BadRequestException('Poll not found');
    }
    return { story, optionCount: sticker.options.length };
  }

  private async pollTally(
    viewerId: string,
    storyId: string,
    stickerIndex: number,
    optionCount: number,
  ) {
    const [groups, mine] = await Promise.all([
      this.prisma.storyPollVote.groupBy({
        by: ['option'],
        where: { storyId, stickerIndex },
        _count: { _all: true },
      }),
      this.prisma.storyPollVote.findUnique({
        where: {
          storyId_userId_stickerIndex: { storyId, userId: viewerId, stickerIndex },
        },
        select: { option: true },
      }),
    ]);
    const counts = Array.from({ length: optionCount }, () => 0);
    for (const g of groups) {
      if (g.option >= 0 && g.option < optionCount) counts[g.option] = g._count._all;
    }
    return {
      stickerIndex,
      counts,
      total: counts.reduce((a, b) => a + b, 0),
      myVote: mine?.option ?? null,
    };
  }

  /** Current results for a story poll (and the viewer's own vote). */
  async pollResults(viewerId: string, storyId: string, stickerIndex: number) {
    const { optionCount } = await this.pollSticker(viewerId, storyId, stickerIndex);
    return this.pollTally(viewerId, storyId, stickerIndex, optionCount);
  }

  /** One vote per viewer per poll; a repeat vote keeps the first choice. */
  async votePoll(
    viewerId: string,
    storyId: string,
    stickerIndex: number,
    option: number,
  ) {
    const { story, optionCount } = await this.pollSticker(
      viewerId,
      storyId,
      stickerIndex,
    );
    if (story.userId === viewerId) {
      throw new BadRequestException("You can't vote on your own poll");
    }
    if (option < 0 || option >= optionCount) {
      throw new BadRequestException('Invalid option');
    }
    await this.prisma.storyPollVote.upsert({
      where: {
        storyId_userId_stickerIndex: { storyId, userId: viewerId, stickerIndex },
      },
      create: { storyId, userId: viewerId, stickerIndex, option },
      update: {},
    });
    return this.pollTally(viewerId, storyId, stickerIndex, optionCount);
  }

  /** Owner-only: who viewed this story */
  async listViewers(userId: string, storyId: string) {
    const story = await this.prisma.story.findFirst({
      where: { id: storyId, userId },
    });
    if (!story) throw new NotFoundException('Story not found');

    const rows = await this.prisma.storyView.findMany({
      where: { storyId },
      orderBy: { viewedAt: 'desc' },
      take: 200,
      include: { viewer: { select: authorSelect } },
    });
    return {
      count: rows.length,
      items: rows.map((r) => ({
        ...r.viewer,
        viewedAt: r.viewedAt,
      })),
    };
  }

  async like(userId: string, storyId: string) {
    const story = await this.prisma.story.findUnique({ where: { id: storyId } });
    if (!story || story.expiresAt <= new Date()) {
      throw new NotFoundException('Story not found');
    }
    await this.assertCanView(userId, story);
    const existing = await this.prisma.storyLike.findUnique({
      where: { storyId_userId: { storyId, userId } },
    });
    await this.prisma.storyLike.upsert({
      where: { storyId_userId: { storyId, userId } },
      create: { storyId, userId },
      update: {},
    });
    if (!existing) {
      void this.notifications.notifyLike({
        recipientId: story.userId,
        actorId: userId,
        target: 'story',
        link: `/story/item/${storyId}`,
      });
    }
    const likesCount = await this.prisma.storyLike.count({ where: { storyId } });
    return { liked: true as const, likesCount };
  }

  async unlike(userId: string, storyId: string) {
    await this.prisma.storyLike.deleteMany({ where: { storyId, userId } });
    const likesCount = await this.prisma.storyLike.count({ where: { storyId } });
    return { liked: false as const, likesCount };
  }

  /** Owner-only: who liked this story */
  async listLikers(userId: string, storyId: string) {
    const story = await this.prisma.story.findFirst({
      where: { id: storyId, userId },
    });
    if (!story) throw new NotFoundException('Story not found');

    const rows = await this.prisma.storyLike.findMany({
      where: { storyId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: authorSelect } },
    });
    return {
      count: rows.length,
      items: rows.map((r) => ({
        ...r.user,
        likedAt: r.createdAt,
      })),
    };
  }

  async remove(userId: string, storyId: string) {
    const story = await this.prisma.story.findFirst({
      where: { id: storyId, userId },
    });
    if (!story) throw new NotFoundException('Story not found');
    await this.prisma.story.delete({ where: { id: storyId } });
    return { success: true as const };
  }

  async reply(userId: string, storyId: string, text: string) {
    return this.messages.replyToStory(userId, storyId, text);
  }

  /** Add someone's story media to your own story (Instagram "Share to story") */
  async reshare(
    userId: string,
    storyId: string,
    opts?: { caption?: string; closeFriendsOnly?: boolean },
  ) {
    const source = await this.prisma.story.findUnique({
      where: { id: storyId },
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
    if (!source || source.expiresAt <= new Date()) {
      throw new NotFoundException('Story not found');
    }
    if (source.userId === userId) {
      throw new BadRequestException('This is already your story');
    }
    await this.assertCanView(userId, source);

    const caption =
      opts?.caption?.trim() ||
      `Shared from @${source.user.username}`;

    const story = await this.prisma.story.create({
      data: {
        userId,
        imageUrl: source.imageUrl,
        mediaType: source.mediaType,
        caption,
        closeFriendsOnly: Boolean(opts?.closeFriendsOnly),
        expiresAt: new Date(Date.now() + STORY_TTL_MS),
      },
      include: {
        user: { select: authorSelect },
        likes: { where: { userId }, select: { id: true } },
        _count: { select: { views: true, likes: true } },
      },
    });
    return this.toStoryDto(story, userId, false);
  }

  private async assertCanView(
    viewerId: string,
    story: {
      userId: string;
      closeFriendsOnly: boolean;
      closeFriendsListId?: string | null;
    },
  ) {
    if (story.userId === viewerId) return;

    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: story.userId },
          { blockerId: story.userId, blockedId: viewerId },
        ],
      },
    });
    if (blocked) throw new NotFoundException('Story not found');

    if (story.closeFriendsOnly) {
      const cf = story.closeFriendsListId
        ? await this.prisma.closeFriend.findUnique({
            where: {
              listId_friendId: {
                listId: story.closeFriendsListId,
                friendId: viewerId,
              },
            },
          })
        : await this.prisma.closeFriend.findFirst({
            where: { ownerId: story.userId, friendId: viewerId },
          });
      if (!cf) throw new ForbiddenException('This story is for Close Friends');
    }

    const author = await this.prisma.user.findUnique({
      where: { id: story.userId },
    });
    if (!author || author.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('Story not found');
    }
    if (author.isPrivate) {
      const follow = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: story.userId,
          },
        },
      });
      if (!follow) throw new ForbiddenException('This account is private');
    }
  }

  /**
   * Sanitize "Add Yours" stickers on a new story. A sticker with a rootId
   * joins that chain (normalized to the chain's first story, prompt copied
   * from it); one without starts a new chain rooted at this story.
   */
  private async normalizeAddYours(userId: string, stickers: unknown[]) {
    let rootId: string | null = null;
    const out: unknown[] = [];
    let seen = false;
    for (const raw of stickers) {
      const st = raw as { type?: unknown; prompt?: unknown; rootId?: unknown };
      if (!st || st.type !== 'add_yours') {
        out.push(raw);
        continue;
      }
      if (seen) continue; // one chain per story
      seen = true;
      let prompt =
        typeof st.prompt === 'string' ? st.prompt.trim().slice(0, 80) : '';
      if (typeof st.rootId === 'string' && st.rootId) {
        const joined = await this.prisma.story.findUnique({
          where: { id: st.rootId },
          select: {
            id: true,
            userId: true,
            closeFriendsOnly: true,
            closeFriendsListId: true,
            addYoursRootId: true,
            stickers: true,
          },
        });
        if (!joined) throw new BadRequestException('That Add Yours chain is gone');
        await this.assertCanView(userId, joined);
        rootId = joined.addYoursRootId ?? joined.id;
        const rootPrompt = await this.chainPrompt(rootId);
        if (rootPrompt) prompt = rootPrompt;
      }
      if (!prompt) continue;
      out.push({ type: 'add_yours', prompt, ...(rootId ? { rootId } : {}) });
    }
    return { stickers: out, rootId };
  }

  private async chainPrompt(rootId: string): Promise<string | null> {
    const rows = await this.prisma.story.findMany({
      where: { OR: [{ id: rootId }, { addYoursRootId: rootId }] },
      orderBy: { createdAt: 'asc' },
      take: 3,
      select: { stickers: true },
    });
    for (const r of rows) {
      const st = (Array.isArray(r.stickers) ? r.stickers : []).find(
        (x) => (x as { type?: string })?.type === 'add_yours',
      ) as { prompt?: string } | undefined;
      if (st?.prompt) return st.prompt;
    }
    return null;
  }

  private withAddYoursRoot(stickers: unknown, storyId: string) {
    if (!Array.isArray(stickers)) return [];
    return stickers.map((x) => {
      const st = x as { type?: string; rootId?: string };
      return st?.type === 'add_yours' && !st.rootId
        ? { ...st, rootId: storyId }
        : x;
    });
  }

  /** Response counts + a few recent faces for every chain in `items`. */
  private async attachAddYours(
    viewerId: string,
    items: { stickers: unknown; addYours?: unknown }[],
  ) {
    const rootIds = new Set<string>();
    for (const it of items) {
      for (const x of it.stickers as { type?: string; rootId?: string }[]) {
        if (x?.type === 'add_yours' && x.rootId) rootIds.add(x.rootId);
      }
    }
    if (!rootIds.size) return;
    const summaries = new Map<
      string,
      Awaited<ReturnType<StoriesService['chainSummary']>>
    >();
    await Promise.all(
      [...rootIds].map(async (id) => {
        summaries.set(id, await this.chainSummary(viewerId, id));
      }),
    );
    for (const it of items) {
      const st = (it.stickers as { type?: string; rootId?: string }[]).find(
        (x) => x?.type === 'add_yours' && x.rootId,
      );
      if (st?.rootId) it.addYours = summaries.get(st.rootId) ?? null;
    }
  }

  private async chainSummary(viewerId: string, rootId: string) {
    const [count, recent] = await Promise.all([
      this.prisma.story.count({
        where: { OR: [{ id: rootId }, { addYoursRootId: rootId }] },
      }),
      this.prisma.story.findMany({
        where: {
          OR: [{ id: rootId }, { addYoursRootId: rootId }],
          closeFriendsOnly: false,
          user: { isPrivate: false, status: UserStatus.ACTIVE },
        },
        orderBy: { createdAt: 'desc' },
        distinct: ['userId'],
        take: 3,
        select: { user: { select: authorSelect } },
      }),
    ]);
    const mine = await this.prisma.story.findFirst({
      where: {
        userId: viewerId,
        OR: [{ id: rootId }, { addYoursRootId: rootId }],
      },
      select: { id: true },
    });
    return {
      rootId,
      count,
      participants: recent.map((r) => r.user),
      joined: Boolean(mine),
    };
  }

  /**
   * Chain view: the prompt, who started it, and every live story in the
   * chain the viewer is allowed to see.
   */
  async addYoursChain(viewerId: string, rootId: string) {
    const prompt = await this.chainPrompt(rootId);
    if (!prompt) throw new NotFoundException('Add Yours chain not found');
    const root = await this.prisma.story.findUnique({
      where: { id: rootId },
      select: { user: { select: authorSelect } },
    });
    const [blocked, following, cfOf, total] = await Promise.all([
      this.prisma.block.findMany({
        where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
        select: { blockerId: true, blockedId: true },
      }),
      this.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      }),
      this.prisma.closeFriend.findMany({
        where: { friendId: viewerId },
        select: { listId: true, ownerId: true },
      }),
      this.prisma.story.count({
        where: { OR: [{ id: rootId }, { addYoursRootId: rootId }] },
      }),
    ]);
    const blockedIds = new Set(
      blocked.map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId)),
    );
    const followingIds = new Set(following.map((f) => f.followingId));
    const cfLists = new Set(cfOf.map((c) => c.listId));
    const cfOwners = new Set(cfOf.map((c) => c.ownerId));

    const rows = await this.prisma.story.findMany({
      where: {
        OR: [{ id: rootId }, { addYoursRootId: rootId }],
        expiresAt: { gt: new Date() },
        user: { status: UserStatus.ACTIVE },
      },
      orderBy: { createdAt: 'desc' },
      take: 120,
      include: {
        user: { select: { ...authorSelect, isPrivate: true } },
        likes: { where: { userId: viewerId }, select: { id: true } },
        _count: { select: { views: true, likes: true } },
      },
    });
    const visible = rows.filter((s) => {
      if (s.userId === viewerId) return true;
      if (blockedIds.has(s.userId)) return false;
      if (s.user.isPrivate && !followingIds.has(s.userId)) return false;
      if (s.closeFriendsOnly) {
        return s.closeFriendsListId
          ? cfLists.has(s.closeFriendsListId)
          : cfOwners.has(s.userId);
      }
      return true;
    });
    return {
      rootId,
      prompt,
      startedBy: root?.user ?? null,
      total,
      joined: rows.some((s) => s.userId === viewerId),
      items: visible.slice(0, 60).map((s) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { isPrivate, ...user } = s.user;
        return this.toStoryDto({ ...s, user }, viewerId, false);
      }),
    };
  }

  private toStoryDto(
    s: {
      id: string;
      imageUrl: string;
      mediaType?: MediaKind;
      caption: string | null;
      closeFriendsOnly: boolean;
      expiresAt: Date;
      createdAt: Date;
      userId: string;
      user: {
        id: string;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
      };
      _count?: { views?: number; likes?: number };
      likes?: { id: string }[];
    },
    viewerId: string,
    seen: boolean,
  ) {
    const mediaType =
      s.mediaType === MediaKind.VIDEO || s.mediaType === MediaKind.IMAGE
        ? s.mediaType
        : /\/video\/upload\//i.test(s.imageUrl) ||
            /\.(mp4|webm|mov|m4v)(\?|$)/i.test(s.imageUrl)
          ? MediaKind.VIDEO
          : MediaKind.IMAGE;

    const isOwn = s.userId === viewerId;
    return {
      id: s.id,
      imageUrl: s.imageUrl,
      mediaType,
      caption: s.caption,
      closeFriendsOnly: s.closeFriendsOnly,
      stickers: this.withAddYoursRoot(
        (s as { stickers?: unknown }).stickers,
        s.id,
      ),
      ttlHours: (s as { ttlHours?: number }).ttlHours ?? 24,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
      user: s.user,
      seen,
      isOwn,
      viewsCount: isOwn ? (s._count?.views ?? 0) : undefined,
      likesCount: s._count?.likes ?? 0,
      likedByViewer: Boolean(s.likes?.length),
    };
  }
}
