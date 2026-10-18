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
    return {
      id: n.id,
      type: n.type,
      postId: n.postId,
      commentId: n.commentId,
      conversationId: n.conversationId,
      messageId: n.messageId,
      preview: n.preview,
      link: n.link ?? null,
      readAt: n.readAt,
      createdAt: n.createdAt,
      actor: n.actor,
    };
  }
}
