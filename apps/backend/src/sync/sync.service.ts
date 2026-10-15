import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  async changesSince(userId: string, sinceRaw: string) {
    const since = new Date(sinceRaw);
    if (Number.isNaN(since.getTime())) {
      throw new BadRequestException('since must be an ISO timestamp');
    }
    const serverTime = new Date().toISOString();

    const [postsUpserted, postsDeleted, inboxUpserted] = await Promise.all([
      this.prisma.post.findMany({
        where: {
          archivedAt: null,
          updatedAt: { gt: since },
          OR: [
            { userId },
            {
              user: {
                followers: { some: { followerId: userId } },
              },
            },
          ],
        },
        orderBy: { updatedAt: 'asc' },
        take: 100,
        select: {
          id: true,
          imageUrl: true,
          mediaType: true,
          caption: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              avatarUrl: true,
            },
          },
        },
      }),
      this.prisma.post.findMany({
        where: {
          archivedAt: { gt: since },
          OR: [
            { userId },
            {
              user: {
                followers: { some: { followerId: userId } },
              },
            },
          ],
        },
        select: { id: true },
        take: 100,
      }),
      this.prisma.conversation.findMany({
        where: {
          updatedAt: { gt: since },
          OR: [
            { userLowId: userId },
            { userHighId: userId },
            { members: { some: { userId } } },
          ],
        },
        orderBy: { updatedAt: 'desc' },
        take: 50,
        select: { id: true, updatedAt: true, kind: true, title: true },
      }),
    ]);

    return {
      serverTime,
      posts: {
        upserted: postsUpserted.map((p) => ({
          id: p.id,
          imageUrl: p.imageUrl,
          mediaType: p.mediaType,
          caption: p.caption,
          createdAt: p.createdAt.toISOString(),
          author: p.user,
        })),
        deletedIds: postsDeleted.map((p) => p.id),
      },
      inbox: {
        upserted: inboxUpserted.map((c) => ({
          id: c.id,
          kind: c.kind,
          title: c.title,
          updatedAt: c.updatedAt.toISOString(),
          // Lean stub — clients should refetch thread/inbox row for full DTO
          status: 'ACCEPTED' as const,
          otherUser: null,
          lastMessage: null,
          unread: false,
          unreadCount: 0,
        })),
        deletedIds: [] as string[],
      },
      notifications: {
        upserted: [] as unknown[],
        deletedIds: [] as string[],
      },
    };
  }
}
