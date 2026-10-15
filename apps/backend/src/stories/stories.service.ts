import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaKind, UserStatus } from '@prisma/client';
import { MessagesService } from '../messages/messages.service';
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
  ) {}

  async create(
    userId: string,
    opts: {
      file?: Express.Multer.File;
      imageUrl?: string;
      mediaType?: MediaKind;
      caption?: string;
      closeFriendsOnly?: boolean;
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

    const story = await this.prisma.story.create({
      data: {
        userId,
        imageUrl,
        mediaType,
        caption: opts.caption?.trim() || null,
        closeFriendsOnly: Boolean(opts.closeFriendsOnly),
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
    await this.prisma.storyLike.upsert({
      where: { storyId_userId: { storyId, userId } },
      create: { storyId, userId },
      update: {},
    });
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
    story: { userId: string; closeFriendsOnly: boolean },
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
      const cf = await this.prisma.closeFriend.findUnique({
        where: {
          ownerId_friendId: {
            ownerId: story.userId,
            friendId: viewerId,
          },
        },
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
