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

type PrefCategory = 'posts' | 'following';

const TYPE_PREF: Partial<Record<NotificationType, PrefCategory>> = {
  LIKE: 'posts',
  COMMENT: 'posts',
  FOLLOW: 'following',
  FOLLOW_REQUEST: 'following',
  FOLLOW_ACCEPT: 'following',
};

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
      },
      include: { actor: { select: actorSelect } },
    });

    const dto = this.toDto(created);
    this.realtime.emitNotification(input.recipientId, dto);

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
      default:
        return 'You have a new notification';
    }
  }

  async list(userId: string, opts?: { cursor?: string; limit?: number }) {
    const take = Math.min(Math.max(opts?.limit ?? 30, 1), 50);
    const where: Prisma.NotificationWhereInput = {
      recipientId: userId,
      type: { in: ACTIVITY_TYPES },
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

  async unreadCount(userId: string) {
    const count = await this.prisma.notification.count({
      where: {
        recipientId: userId,
        readAt: null,
        type: { in: ACTIVITY_TYPES },
      },
    });
    return { count };
  }

  async markRead(userId: string, ids?: string[]) {
    const where: Prisma.NotificationWhereInput = {
      recipientId: userId,
      readAt: null,
      type: { in: ACTIVITY_TYPES },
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
      readAt: n.readAt,
      createdAt: n.createdAt,
      actor: n.actor,
    };
  }
}
