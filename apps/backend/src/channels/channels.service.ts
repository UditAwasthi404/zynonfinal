import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

/** Members react to broadcasts with one of these (reactions-only channels). */
export const CHANNEL_REACTIONS = ['❤️', '🔥', '😂', '😮', '😢', '👏'] as const;

const ownerSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

@Injectable()
export class ChannelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(ownerId: string, name: string, description?: string) {
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) throw new BadRequestException('Name required');
    try {
      const channel = await this.prisma.channel.create({
        data: {
          ownerId,
          name: trimmed,
          description: description?.trim().slice(0, 280) || null,
          updatedAt: new Date(),
          members: { create: { userId: ownerId } },
        },
      });
      return channel;
    } catch {
      throw new BadRequestException('Channel name already exists');
    }
  }

  async mine(userId: string) {
    const memberships = await this.prisma.channelMember.findMany({
      where: { userId },
      include: {
        channel: {
          include: {
            owner: {
              select: { id: true, username: true, avatarUrl: true },
            },
            _count: { select: { members: true } },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
    const ids = memberships.map((m) => m.channel.id);
    const lasts = ids.length
      ? await this.prisma.channelMessage.findMany({
          where: { channelId: { in: ids } },
          orderBy: { createdAt: 'desc' },
          distinct: ['channelId'],
          select: { channelId: true, text: true, createdAt: true },
        })
      : [];
    const lastById = new Map(lasts.map((l) => [l.channelId, l]));
    const unread = await Promise.all(
      memberships.map((m) =>
        m.channel.ownerId === userId
          ? 0
          : this.prisma.channelMessage.count({
              where: {
                channelId: m.channel.id,
                senderId: m.channel.ownerId,
                createdAt: { gt: m.lastReadAt ?? m.joinedAt },
              },
            }),
      ),
    );
    return memberships
      .map((m, i) => ({
        ...m.channel,
        membersCount: m.channel._count.members,
        muted: m.muted,
        isOwner: m.channel.ownerId === userId,
        unreadCount: unread[i],
        lastMessage: lastById.get(m.channel.id) ?? null,
      }))
      .sort((a, b) => {
        const at = (a.lastMessage?.createdAt ?? a.createdAt).getTime();
        const bt = (b.lastMessage?.createdAt ?? b.createdAt).getTime();
        return bt - at;
      });
  }

  /** Channels a creator runs, for their profile (with the viewer's status). */
  async byOwner(viewerId: string, username: string) {
    const owner = await this.prisma.user.findFirst({
      where: { username: username.toLowerCase() },
      select: { id: true },
    });
    if (!owner) throw new NotFoundException('User not found');
    const [channels, follows] = await Promise.all([
      this.prisma.channel.findMany({
        where: { ownerId: owner.id },
        orderBy: { createdAt: 'asc' },
        include: {
          owner: { select: ownerSelect },
          _count: { select: { members: true } },
          members: { where: { userId: viewerId }, select: { id: true } },
        },
      }),
      this.isFollower(viewerId, owner.id),
    ]);
    return channels.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      owner: c.owner,
      membersCount: c._count.members,
      joined: c.members.length > 0,
      isOwner: c.ownerId === viewerId,
      canJoin: c.ownerId === viewerId || follows,
    }));
  }

  private async isFollower(viewerId: string, ownerId: string) {
    if (viewerId === ownerId) return true;
    const f = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId: viewerId, followingId: ownerId },
      },
      select: { followerId: true },
    });
    return Boolean(f);
  }

  /**
   * Channel page: info + the owner's broadcasts with reaction tallies.
   * Opening it marks the channel read for members.
   */
  async detail(viewerId: string, channelId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        owner: { select: ownerSelect },
        _count: { select: { members: true } },
      },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    const member = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId: viewerId } },
    });
    const isOwner = channel.ownerId === viewerId;
    const base = {
      id: channel.id,
      name: channel.name,
      description: channel.description,
      owner: channel.owner,
      membersCount: channel._count.members,
      isOwner,
      joined: Boolean(member),
      muted: member?.muted ?? false,
      canJoin: isOwner || (await this.isFollower(viewerId, channel.ownerId)),
      reactions: CHANNEL_REACTIONS,
    };
    if (!member) return { ...base, messages: [] };

    const rows = await this.prisma.channelMessage.findMany({
      where: { channelId, senderId: channel.ownerId },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: { id: true, text: true, createdAt: true },
    });
    const ids = rows.map((r) => r.id);
    const [tallies, mine] = await Promise.all([
      this.prisma.channelReaction.groupBy({
        by: ['messageId', 'emoji'],
        where: { messageId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.channelReaction.findMany({
        where: { messageId: { in: ids }, userId: viewerId },
        select: { messageId: true, emoji: true },
      }),
    ]);
    const mineById = new Map(mine.map((m) => [m.messageId, m.emoji]));
    const tallyById = new Map<string, Record<string, number>>();
    for (const t of tallies) {
      const rec = tallyById.get(t.messageId) ?? {};
      rec[t.emoji] = t._count._all;
      tallyById.set(t.messageId, rec);
    }
    await this.prisma.channelMember.update({
      where: { id: member.id },
      data: { lastReadAt: new Date() },
    });
    return {
      ...base,
      messages: rows.reverse().map((r) => ({
        ...r,
        reactions: tallyById.get(r.id) ?? {},
        myReaction: mineById.get(r.id) ?? null,
      })),
    };
  }

  /** Set / change / clear (emoji = null) the viewer's reaction. */
  async react(userId: string, messageId: string, emoji: string | null) {
    const msg = await this.prisma.channelMessage.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true },
    });
    if (!msg) throw new NotFoundException('Message not found');
    const member = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId: msg.channelId, userId } },
    });
    if (!member) throw new ForbiddenException('Join the channel to react');
    if (emoji === null || emoji === '') {
      await this.prisma.channelReaction.deleteMany({
        where: { messageId, userId },
      });
    } else {
      if (!(CHANNEL_REACTIONS as readonly string[]).includes(emoji)) {
        throw new BadRequestException('Unsupported reaction');
      }
      await this.prisma.channelReaction.upsert({
        where: { messageId_userId: { messageId, userId } },
        create: { messageId, userId, emoji },
        update: { emoji },
      });
    }
    const tallies = await this.prisma.channelReaction.groupBy({
      by: ['emoji'],
      where: { messageId },
      _count: { _all: true },
    });
    return {
      messageId,
      myReaction: emoji || null,
      reactions: Object.fromEntries(
        tallies.map((t) => [t.emoji, t._count._all]),
      ),
    };
  }

  async setMuted(userId: string, channelId: string, muted: boolean) {
    const res = await this.prisma.channelMember.updateMany({
      where: { channelId, userId },
      data: { muted },
    });
    if (!res.count) throw new NotFoundException('Not a member');
    return { muted };
  }

  async deleteMessage(userId: string, messageId: string) {
    const msg = await this.prisma.channelMessage.findUnique({
      where: { id: messageId },
      select: { id: true, channel: { select: { ownerId: true } } },
    });
    if (!msg) throw new NotFoundException('Message not found');
    if (msg.channel.ownerId !== userId) {
      throw new ForbiddenException('Only the owner can delete broadcasts');
    }
    await this.prisma.channelMessage.delete({ where: { id: messageId } });
    return { deleted: true as const };
  }

  async join(userId: string, channelId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    if (!(await this.isFollower(userId, channel.ownerId))) {
      throw new ForbiddenException('Follow the creator to join their channel');
    }
    await this.prisma.channelMember.upsert({
      where: { channelId_userId: { channelId, userId } },
      create: { channelId, userId },
      update: {},
    });
    return { joined: true as const };
  }

  async leave(userId: string, channelId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    if (channel.ownerId === userId) {
      throw new BadRequestException('Owner cannot leave; delete instead');
    }
    await this.prisma.channelMember.deleteMany({
      where: { channelId, userId },
    });
    return { left: true as const };
  }

  /** In-app notice to un-muted members (coalesced per channel). */
  private async notifyMembers(channelId: string, ownerId: string, text: string) {
    try {
      const members = await this.prisma.channelMember.findMany({
        where: { channelId, muted: false, userId: { not: ownerId } },
        select: { userId: true },
        take: 1000,
      });
      await this.notifications.fanout({
        recipientIds: members.map((m) => m.userId),
        actorId: ownerId,
        type: NotificationType.CHANNEL_POST,
        link: `/channels/${channelId}`,
        preview: text.slice(0, 140),
      });
    } catch {
      /* best effort */
    }
  }

  async broadcast(userId: string, channelId: string, text: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    if (channel.ownerId !== userId) {
      throw new ForbiddenException('Only owner can broadcast');
    }
    const trimmed = text.trim();
    if (!trimmed) throw new BadRequestException('Empty message');
    const msg = await this.prisma.channelMessage.create({
      data: {
        channelId,
        senderId: userId,
        text: trimmed.slice(0, 2000),
      },
    });
    void this.notifyMembers(channelId, userId, trimmed);
    return msg;
  }

  /**
   * Broadcast channels are one-to-many: members react, they don't post.
   * Kept for older clients — only the owner may "reply" (= broadcast).
   */
  async reply(userId: string, channelId: string, text: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      select: { ownerId: true },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    if (channel.ownerId !== userId) {
      throw new ForbiddenException('Channel members can react, not post');
    }
    const trimmed = text.trim();
    if (!trimmed) throw new BadRequestException('Empty message');
    const msg = await this.prisma.channelMessage.create({
      data: {
        channelId,
        senderId: userId,
        text: trimmed.slice(0, 2000),
      },
    });
    void this.notifyMembers(channelId, userId, trimmed);
    return msg;
  }

  async messages(userId: string, channelId: string) {
    const member = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId } },
    });
    if (!member) throw new ForbiddenException('Not a member');
    const channel = await this.prisma.channel.findUniqueOrThrow({
      where: { id: channelId },
      select: { ownerId: true },
    });
    return this.prisma.channelMessage.findMany({
      where: { channelId, senderId: channel.ownerId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async delete(userId: string, channelId: string) {
    const channel = await this.prisma.channel.findFirst({
      where: { id: channelId, ownerId: userId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
    await this.prisma.channel.delete({ where: { id: channelId } });
    return { deleted: true as const };
  }
}
