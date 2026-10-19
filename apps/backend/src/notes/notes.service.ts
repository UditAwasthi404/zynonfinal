import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { MessagesService } from '../messages/messages.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const NOTE_TTL_MS = 24 * 60 * 60 * 1000;

const userSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

/** Split legacy notes that baked "♪ title" into the text body. */
function parseLegacyMusic(text: string): {
  text: string;
  audioTitle: string | null;
} {
  const lines = text.split('\n');
  const musicLine = lines.find((l) => l.trimStart().startsWith('♪'));
  if (!musicLine) return { text, audioTitle: null };
  const audioTitle = musicLine.replace(/^♪\s*/, '').trim() || null;
  const cleaned = lines
    .filter((l) => l !== musicLine)
    .join('\n')
    .trim();
  return { text: cleaned || text, audioTitle };
}

@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messages: MessagesService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(
    userId: string,
    text: string,
    music?: { audioTitle?: string; audioUrl?: string },
  ) {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 60) {
      throw new BadRequestException('Note must be 1–60 characters');
    }
    const audioTitle = music?.audioTitle?.trim() || null;
    const audioUrl = music?.audioUrl?.trim() || null;
    await this.prisma.note.deleteMany({ where: { userId } });
    return this.prisma.note.create({
      data: {
        userId,
        text: trimmed,
        audioTitle,
        audioUrl,
        expiresAt: new Date(Date.now() + NOTE_TTL_MS),
      },
      include: {
        user: { select: userSelect },
      },
    });
  }

  async tray(viewerId: string) {
    const now = new Date();
    await this.prisma.note.deleteMany({ where: { expiresAt: { lt: now } } });

    const [following, muted] = await Promise.all([
      this.prisma.follow.findMany({
        where: { followerId: viewerId },
        select: { followingId: true },
      }),
      this.prisma.noteMute.findMany({
        where: { userId: viewerId },
        select: { mutedUserId: true },
      }),
    ]);
    const mutedSet = new Set(muted.map((m) => m.mutedUserId));
    const ids = [
      viewerId,
      ...following.map((f) => f.followingId).filter((id) => !mutedSet.has(id)),
    ];

    const notes = await this.prisma.note.findMany({
      where: { userId: { in: ids }, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: userSelect },
        likes: {
          where: { userId: viewerId },
          select: { id: true },
        },
        _count: { select: { likes: true, replies: true } },
      },
    });

    return notes.map((n) => {
      const legacy = !n.audioTitle ? parseLegacyMusic(n.text) : null;
      return {
        id: n.id,
        text: legacy?.text ?? n.text,
        audioTitle: n.audioTitle ?? legacy?.audioTitle ?? null,
        audioUrl: n.audioUrl ?? null,
        expiresAt: n.expiresAt,
        createdAt: n.createdAt,
        user: n.user,
        likesCount: n._count.likes,
        repliesCount: n._count.replies,
        likedByViewer: n.likes.length > 0,
        isOwn: n.userId === viewerId,
      };
    });
  }

  async delete(userId: string, noteId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId } });
    if (!note) throw new NotFoundException('Note not found');
    if (note.userId !== userId) throw new ForbiddenException('Not your note');
    await this.prisma.note.delete({ where: { id: noteId } });
    return { deleted: true as const };
  }

  async like(userId: string, noteId: string) {
    const note = await this.requireVisibleNote(userId, noteId);
    const existing = await this.prisma.noteLike.findUnique({
      where: { noteId_userId: { noteId, userId } },
    });
    await this.prisma.noteLike.upsert({
      where: { noteId_userId: { noteId, userId } },
      create: { noteId, userId },
      update: {},
    });
    if (!existing) {
      void this.notifications.notifyLike({
        recipientId: note.userId,
        actorId: userId,
        target: 'note',
        link: `/note/item/${noteId}`,
      });
    }
    const likesCount = await this.prisma.noteLike.count({ where: { noteId } });
    return { liked: true as const, likesCount };
  }

  async unlike(userId: string, noteId: string) {
    await this.requireVisibleNote(userId, noteId);
    await this.prisma.noteLike.deleteMany({ where: { noteId, userId } });
    const likesCount = await this.prisma.noteLike.count({ where: { noteId } });
    return { liked: false as const, likesCount };
  }

  async listLikers(userId: string, noteId: string) {
    const note = await this.prisma.note.findFirst({
      where: { id: noteId, userId },
    });
    if (!note) throw new NotFoundException('Note not found');
    const rows = await this.prisma.noteLike.findMany({
      where: { noteId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: userSelect } },
    });
    return {
      count: rows.length,
      items: rows.map((r) => ({ ...r.user, likedAt: r.createdAt })),
    };
  }

  async reply(userId: string, noteId: string, text: string) {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 500) {
      throw new BadRequestException('Reply must be 1–500 characters');
    }
    const note = await this.requireVisibleNote(userId, noteId);
    if (note.userId === userId) {
      throw new BadRequestException('You cannot reply to your own note');
    }

    // DM first so a messaging failure doesn't leave an orphan reply row.
    const message = await this.messages.replyToNote(userId, noteId, trimmed);
    const reply = await this.prisma.noteReply.create({
      data: { noteId, userId, text: trimmed },
      include: { user: { select: userSelect } },
    });

    return {
      id: reply.id,
      text: reply.text,
      createdAt: reply.createdAt,
      user: reply.user,
      conversationId:
        (message as { conversationId?: string }).conversationId ?? null,
      messageId: message.id,
    };
  }

  async listReplies(userId: string, noteId: string) {
    const note = await this.prisma.note.findFirst({
      where: { id: noteId, userId },
    });
    if (!note) throw new NotFoundException('Note not found');
    const rows = await this.prisma.noteReply.findMany({
      where: { noteId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: userSelect } },
    });
    return {
      count: rows.length,
      items: rows.map((r) => ({
        id: r.id,
        text: r.text,
        createdAt: r.createdAt,
        user: r.user,
      })),
    };
  }

  async mute(userId: string, username: string) {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!target || target.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('User not found');
    }
    await this.prisma.noteMute.upsert({
      where: {
        userId_mutedUserId: { userId, mutedUserId: target.id },
      },
      create: { userId, mutedUserId: target.id },
      update: {},
    });
    return { muted: true as const };
  }

  async unmute(userId: string, username: string) {
    const target = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!target) return { muted: false as const };
    await this.prisma.noteMute.deleteMany({
      where: { userId, mutedUserId: target.id },
    });
    return { muted: false as const };
  }

  /** Note must be live and viewer must be author or a follower. */
  private async requireVisibleNote(viewerId: string, noteId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId } });
    if (!note || note.expiresAt <= new Date()) {
      throw new NotFoundException('Note not found');
    }
    if (note.userId === viewerId) return note;
    const following = await this.prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: viewerId,
          followingId: note.userId,
        },
      },
    });
    if (!following) throw new ForbiddenException('Note not available');
    const muted = await this.prisma.noteMute.findUnique({
      where: {
        userId_mutedUserId: { userId: viewerId, mutedUserId: note.userId },
      },
    });
    if (muted) throw new ForbiddenException('Note not available');
    return note;
  }
}
