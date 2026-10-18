import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ChannelsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(ownerId: string, name: string, description?: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Name required');
    try {
      const channel = await this.prisma.channel.create({
        data: {
          ownerId,
          name: trimmed,
          description: description?.trim() || null,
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
    return memberships.map((m) => ({
      ...m.channel,
      membersCount: m.channel._count.members,
      muted: m.muted,
    }));
  }

  async join(userId: string, channelId: string) {
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
    });
    if (!channel) throw new NotFoundException('Channel not found');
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
    return this.prisma.channelMessage.create({
      data: {
        channelId,
        senderId: userId,
        text: trimmed.slice(0, 2000),
      },
    });
  }

  /** Member reply in a channel (Wave 9). */
  async reply(userId: string, channelId: string, text: string) {
    const member = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId } },
    });
    if (!member) throw new ForbiddenException('Not a member');
    const trimmed = text.trim();
    if (!trimmed) throw new BadRequestException('Empty message');
    return this.prisma.channelMessage.create({
      data: {
        channelId,
        senderId: userId,
        text: trimmed.slice(0, 2000),
      },
    });
  }

  async messages(userId: string, channelId: string) {
    const member = await this.prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId } },
    });
    if (!member) throw new ForbiddenException('Not a member');
    return this.prisma.channelMessage.findMany({
      where: { channelId },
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
