import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const NOTE_TTL_MS = 24 * 60 * 60 * 1000;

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
  constructor(private readonly prisma: PrismaService) {}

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
}
