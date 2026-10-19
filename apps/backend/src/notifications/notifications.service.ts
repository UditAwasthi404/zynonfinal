import { Injectable } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { MessagesRealtimeService } from '../messages/messages-realtime.service';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from './push.service';

const actorSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

type LikeActor = {
  id: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

/** Stored in Notification.preview for coalesced LIKE rows. */
type LikePreviewV1 = {
  v: 1;
  kind: 'like';
  target: 'post' | 'story' | 'note';
  count: number;
  actors: LikeActor[];
};

function parseLikePreview(raw: string | null | undefined): LikePreviewV1 | null {
  if (!raw?.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LikePreviewV1>;
    if (parsed?.v !== 1 || parsed.kind !== 'like') return null;
    if (parsed.target !== 'post' && parsed.target !== 'story' && parsed.target !== 'note') {
      return null;
    }
    return {
      v: 1,
      kind: 'like',
      target: parsed.target,
      count: Math.max(1, Number(parsed.count) || 1),
      actors: Array.isArray(parsed.actors) ? parsed.actors.slice(0, 2) : [],
    };
  } catch {
    return null;
  }
}

/** Activity feed only — messages live in the Messages inbox. */
const ACTIVITY_TYPES: NotificationType[] = [
  NotificationType.LIKE,
  NotificationType.COMMENT,
  NotificationType.FOLLOW,
  NotificationType.FOLLOW_REQUEST,
  NotificationType.FOLLOW_ACCEPT,
];

/**
 * Newer types only go to clients that ask for them (?include=extended), so
 * older mobile builds never see rows they can't render or navigate.
 */
const EXTENDED_TYPES: NotificationType[] = [
  ...ACTIVITY_TYPES,
  NotificationType.COLLAB_INVITE,
  NotificationType.CHANNEL_POST,
  NotificationType.COMMUNITY_POST,
  NotificationType.BLEND_INVITE,
];

/** Broadcast-style types: in-app only (no phone buzz), coalesced. */
const IN_APP_ONLY = new Set<NotificationType>([
  NotificationType.CHANNEL_POST,
  NotificationType.COMMUNITY_POST,
]);

const FANOUT_CAP = 1000;

type PrefCategory = 'posts' | 'following';

const TYPE_PREF: Partial<Record<NotificationType, PrefCategory>> = {
  LIKE: 'posts',
  COMMENT: 'posts',
  FOLLOW: 'following',
  FOLLOW_REQUEST: 'following',
  FOLLOW_ACCEPT: 'following',
  COLLAB_INVITE: 'posts',
  CHANNEL_POST: 'following',
  COMMUNITY_POST: 'following',
  BLEND_INVITE: 'following',
};

const typesFor = (extended?: boolean) => (extended ? EXTENDED_TYPES : ACTIVITY_TYPES);

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: MessagesRealtimeService,
    private readonly push: PushService,
  ) {}

  async create(input: {
    recipientId: string;
    actorId: string;
    type: NotificationType;
    postId?: string;
    commentId?: string;
    conversationId?: string;
    messageId?: string;
    preview?: string;
    link?: string;
  }) {
    if (input.recipientId === input.actorId) return null;
    // Messages are handled in the Messages UI, not the activity feed.
    if (input.type === NotificationType.MESSAGE) return null;

    const pref = TYPE_PREF[input.type];
    if (!pref) return null;

    const allowed = await this.isPrefEnabled(input.recipientId, pref);
    if (!allowed) return null;

    // Restricted actors do not generate activity notifications
    const restricted = await this.prisma.restrictedUser.findUnique({
      where: {
        ownerId_restrictedId: {
          ownerId: input.recipientId,
          restrictedId: input.actorId,
        },
      },
    });
    if (restricted) return null;

    const created = await this.prisma.notification.create({
      data: {
        recipientId: input.recipientId,
        actorId: input.actorId,
        type: input.type,
        postId: input.postId,
        commentId: input.commentId,
        conversationId: input.conversationId,
        messageId: input.messageId,
        preview: input.preview?.slice(0, 280),
        link: input.link ?? null,
      },
      include: { actor: { select: actorSelect } },
    });

    const dto = this.toDto(created);
    this.realtime.emitNotification(input.recipientId, dto);

    if (IN_APP_ONLY.has(input.type)) return created;

    const title = this.pushTitle(input.type);
    const body =
      input.preview?.trim() ||
      this.pushBody(input.type, created.actor.username);
    void this.push
      .sendToUser(input.recipientId, {
        title,
        body,
        data: {
          type: input.type,
          notificationId: created.id,
          ...(input.postId ? { postId: input.postId } : {}),
          ...(created.actor.username
            ? { username: created.actor.username }
            : {}),
          screen: 'notifications',
        },
      })
      .catch(() => undefined);

    return created;
  }

  /**
   * Instagram-style like: one unread row per post/story that rolls up
   * "A, B and N others liked your …".
   */
  async notifyLike(input: {
    recipientId: string;
    actorId: string;
    target: 'post' | 'story' | 'note';
    postId?: string;
    /** Stable path used to group story/note likes, e.g. `/story/item/{id}`. */
    link?: string;
  }) {
    if (input.recipientId === input.actorId) return null;

    const allowed = await this.isPrefEnabled(input.recipientId, 'posts');
    if (!allowed) return null;

    const restricted = await this.prisma.restrictedUser.findUnique({
      where: {
        ownerId_restrictedId: {
          ownerId: input.recipientId,
          restrictedId: input.actorId,
        },
      },
    });
    if (restricted) return null;

    const link =
      input.target === 'post'
        ? input.postId
          ? `/p/${input.postId}`
          : null
        : (input.link ?? null);

    const { count, actors } = await this.likeRollup(input);

    const preview = JSON.stringify({
      v: 1,
      kind: 'like',
      target: input.target,
      count,
      actors,
    } satisfies LikePreviewV1);

    const whereExisting: Prisma.NotificationWhereInput = {
      recipientId: input.recipientId,
      type: NotificationType.LIKE,
      readAt: null,
      ...(input.target === 'post' && input.postId
        ? { postId: input.postId }
        : { link: link ?? undefined, postId: null }),
    };

    const existing = await this.prisma.notification.findFirst({
      where: whereExisting,
      orderBy: { createdAt: 'desc' },
    });

    const row = existing
      ? await this.prisma.notification.update({
          where: { id: existing.id },
          data: {
            actorId: input.actorId,
            preview,
            link,
            postId: input.postId ?? null,
            createdAt: new Date(),
          },
          include: { actor: { select: actorSelect } },
        })
      : await this.prisma.notification.create({
          data: {
            recipientId: input.recipientId,
            actorId: input.actorId,
            type: NotificationType.LIKE,
            postId: input.postId ?? null,
            link,
            preview,
          },
          include: { actor: { select: actorSelect } },
        });

    const dto = this.toDto(row);
    this.realtime.emitNotification(input.recipientId, dto);

    const noun =
      input.target === 'story'
        ? 'story'
        : input.target === 'note'
          ? 'note'
          : 'post';
    void this.push
      .sendToUser(input.recipientId, {
        title: 'New like',
        body: this.formatLikePush(actors, count, noun),
        data: {
          type: NotificationType.LIKE,
          notificationId: row.id,
          ...(input.postId ? { postId: input.postId } : {}),
          screen: 'notifications',
        },
      })
      .catch(() => undefined);

    return row;
  }

  private async likeRollup(input: {
    target: 'post' | 'story' | 'note';
    postId?: string;
    link?: string;
    actorId: string;
  }): Promise<{ count: number; actors: LikeActor[] }> {
    if (input.target === 'post' && input.postId) {
      const [count, rows] = await Promise.all([
        this.prisma.like.count({ where: { postId: input.postId } }),
        this.prisma.like.findMany({
          where: { postId: input.postId },
          orderBy: { createdAt: 'desc' },
          take: 2,
          include: { user: { select: actorSelect } },
        }),
      ]);
      return {
        count,
        actors: rows.map((r) => r.user),
      };
    }

    if (input.target === 'story' && input.link) {
      const storyId = input.link.replace(/^\/story\/item\//, '');
      if (storyId && storyId !== input.link) {
        const [count, rows] = await Promise.all([
          this.prisma.storyLike.count({ where: { storyId } }),
          this.prisma.storyLike.findMany({
            where: { storyId },
            orderBy: { createdAt: 'desc' },
            take: 2,
            include: { user: { select: actorSelect } },
          }),
        ]);
        return { count, actors: rows.map((r) => r.user) };
      }
    }

    if (input.target === 'note' && input.link) {
      const noteId = input.link.replace(/^\/note\/item\//, '');
      if (noteId && noteId !== input.link) {
        const [count, rows] = await Promise.all([
          this.prisma.noteLike.count({ where: { noteId } }),
          this.prisma.noteLike.findMany({
            where: { noteId },
            orderBy: { createdAt: 'desc' },
            take: 2,
            include: { user: { select: actorSelect } },
          }),
        ]);
        return { count, actors: rows.map((r) => r.user) };
      }
    }

    // Fallback: single actor
    const actor = await this.prisma.user.findUnique({
      where: { id: input.actorId },
      select: actorSelect,
    });
    return {
      count: 1,
      actors: actor ? [actor] : [],
    };
  }

  private formatLikePush(
    actors: LikeActor[],
    count: number,
    noun: string,
  ): string {
    const names = actors.map((a) => a.fullName?.trim() || a.username);
    if (count <= 1 || names.length === 0) {
      return `@${names[0] ?? 'Someone'} liked your ${noun}`;
    }
    if (count === 2 && names.length >= 2) {
      return `${names[0]} and ${names[1]} liked your ${noun}`;
    }
    if (names.length >= 2) {
      const others = count - 2;
      return `${names[0]}, ${names[1]} and ${others} ${others === 1 ? 'other' : 'others'} liked your ${noun}`;
    }
    const others = count - 1;
    return `${names[0]} and ${others} ${others === 1 ? 'other' : 'others'} liked your ${noun}`;
  }

  private pushTitle(type: NotificationType) {
    switch (type) {
      case NotificationType.LIKE:
        return 'New like';
      case NotificationType.COMMENT:
        return 'New comment';
      case NotificationType.FOLLOW:
        return 'New follower';
      case NotificationType.FOLLOW_REQUEST:
        return 'Follow request';
      case NotificationType.FOLLOW_ACCEPT:
        return 'Request accepted';
      case NotificationType.COLLAB_INVITE:
        return 'Collab invite';
      default:
        return 'Zynon';
    }
  }

  private pushBody(type: NotificationType, username: string) {
    switch (type) {
      case NotificationType.LIKE:
        return `@${username} liked your post`;
      case NotificationType.COMMENT:
        return `@${username} commented on your post`;
      case NotificationType.FOLLOW:
        return `@${username} started following you`;
      case NotificationType.FOLLOW_REQUEST:
        return `@${username} requested to follow you`;
      case NotificationType.FOLLOW_ACCEPT:
        return `@${username} accepted your follow request`;
      case NotificationType.COLLAB_INVITE:
        return `@${username} invited you to collaborate on a post`;
      default:
        return 'You have a new notification';
    }
  }

  /**
   * One-to-many in-app notice (channel broadcast, community post). If the
   * recipient still has an unread notice for the same link, it's refreshed
   * instead of stacking a new row.
   */
  async fanout(input: {
    recipientIds: string[];
    actorId: string;
    type: NotificationType;
    link: string;
    preview?: string;
  }) {
    const ids = [...new Set(input.recipientIds)]
      .filter((id) => id !== input.actorId)
      .slice(0, FANOUT_CAP);
    if (!ids.length) return { notified: 0 };
    const pref = TYPE_PREF[input.type];
    const [prefs, blocks] = await Promise.all([
      this.prisma.userSettings.findMany({
        where: { userId: { in: ids } },
        select: { userId: true, notifications: true },
      }),
      this.prisma.block.findMany({
        where: {
          OR: [
            { blockerId: input.actorId, blockedId: { in: ids } },
            { blockedId: input.actorId, blockerId: { in: ids } },
          ],
        },
        select: { blockerId: true, blockedId: true },
      }),
    ]);
    const off = new Set(
      prefs
        .filter((p) => pref && ((p.notifications ?? {}) as Record<string, unknown>)[pref] === false)
        .map((p) => p.userId),
    );
    for (const b of blocks) off.add(b.blockerId === input.actorId ? b.blockedId : b.blockerId);
    const targets = ids.filter((id) => !off.has(id));
    if (!targets.length) return { notified: 0 };

    const preview = input.preview?.slice(0, 280) ?? null;
    const now = new Date();
    const existing = await this.prisma.notification.findMany({
      where: { recipientId: { in: targets }, type: input.type, link: input.link, readAt: null },
      select: { id: true, recipientId: true },
    });
    const have = new Set(existing.map((e) => e.recipientId));
    await this.prisma.$transaction([
      this.prisma.notification.updateMany({
        where: { id: { in: existing.map((e) => e.id) } },
        data: { preview, actorId: input.actorId, createdAt: now },
      }),
      this.prisma.notification.createMany({
        data: targets
          .filter((id) => !have.has(id))
          .map((recipientId) => ({
            recipientId,
            actorId: input.actorId,
            type: input.type,
            link: input.link,
            preview,
            createdAt: now,
          })),
      }),
    ]);

    const rows = await this.prisma.notification.findMany({
      where: { recipientId: { in: targets }, type: input.type, link: input.link, createdAt: now },
      include: { actor: { select: actorSelect } },
    });
    for (const r of rows) this.realtime.emitNotification(r.recipientId, this.toDto(r));
    return { notified: rows.length };
  }

  async list(userId: string, opts?: { cursor?: string; limit?: number; extended?: boolean }) {
    const take = Math.min(Math.max(opts?.limit ?? 30, 1), 50);
    const where: Prisma.NotificationWhereInput = {
      recipientId: userId,
      type: { in: typesFor(opts?.extended) },
    };

    if (opts?.cursor) {
      const cursorRow = await this.prisma.notification.findFirst({
        where: { id: opts.cursor, recipientId: userId },
        select: { createdAt: true, id: true },
      });
      if (cursorRow) {
        where.OR = [
          { createdAt: { lt: cursorRow.createdAt } },
          { createdAt: cursorRow.createdAt, id: { lt: cursorRow.id } },
        ];
      }
    }

    const rows = await this.prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      include: { actor: { select: actorSelect } },
    });

    const hasMore = rows.length > take;
    const page = hasMore ? rows.slice(0, take) : rows;

    return {
      items: page.map((n) => this.toDto(n)),
      nextCursor: hasMore ? page[page.length - 1]!.id : null,
    };
  }

  async unreadCount(userId: string, extended?: boolean) {
    const count = await this.prisma.notification.count({
      where: {
        recipientId: userId,
        readAt: null,
        type: { in: typesFor(extended) },
      },
    });
    return { count };
  }

  async markRead(userId: string, ids?: string[], extended?: boolean) {
    const where: Prisma.NotificationWhereInput = {
      recipientId: userId,
      readAt: null,
      type: { in: typesFor(extended) },
    };
    if (ids?.length) where.id = { in: ids };

    const result = await this.prisma.notification.updateMany({
      where,
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  private async isPrefEnabled(userId: string, category: PrefCategory) {
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { notifications: true },
    });
    const map = (settings?.notifications ?? {}) as Record<string, unknown>;
    return map[category] !== false;
  }

  private toDto(
    n: Prisma.NotificationGetPayload<{
      include: { actor: { select: typeof actorSelect } };
    }>,
  ) {
    const like = n.type === NotificationType.LIKE ? parseLikePreview(n.preview) : null;
    const actors =
      like && like.actors.length > 0
        ? like.actors
        : [n.actor];
    const count = like?.count ?? 1;
    return {
      id: n.id,
      type: n.type,
      postId: n.postId,
      commentId: n.commentId,
      conversationId: n.conversationId,
      messageId: n.messageId,
      // Hide raw JSON from clients; human copy is built from aggregation.
      preview: like ? null : n.preview,
      link: n.link ?? null,
      readAt: n.readAt,
      createdAt: n.createdAt,
      actor: actors[0] ?? n.actor,
      aggregation:
        n.type === NotificationType.LIKE
          ? {
              target: like?.target ?? (n.postId ? 'post' : 'post'),
              count,
              actors,
              othersCount: Math.max(0, count - actors.length),
            }
          : null,
    };
  }
}
