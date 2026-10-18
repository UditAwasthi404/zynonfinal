import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ReportReason,
  ReportStatus,
  ReportTargetType,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ModerationService {
  constructor(private readonly prisma: PrismaService) {}

  async listHiddenWords(userId: string) {
    return this.prisma.hiddenWord.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addHiddenWord(userId: string, word: string) {
    const w = word.trim().toLowerCase();
    if (!w || w.length > 40) throw new BadRequestException('Invalid word');
    return this.prisma.hiddenWord.upsert({
      where: { userId_word: { userId, word: w } },
      create: { userId, word: w },
      update: {},
    });
  }

  async removeHiddenWord(userId: string, word: string) {
    await this.prisma.hiddenWord.deleteMany({
      where: { userId, word: word.trim().toLowerCase() },
    });
    return { deleted: true as const };
  }

  /** Returns true if text should be blocked for recipient */
  async textBlockedFor(recipientId: string, text: string): Promise<boolean> {
    const words = await this.prisma.hiddenWord.findMany({
      where: { userId: recipientId },
      select: { word: true },
    });
    if (!words.length) return false;
    const lower = text.toLowerCase();
    return words.some((w) => lower.includes(w.word));
  }

  async isPanicMuted(userId: string): Promise<boolean> {
    const s = await this.prisma.userSettings.findUnique({
      where: { userId },
    });
    if (!s?.panicMuteUntil) return false;
    if (s.panicMuteUntil.getTime() < Date.now()) {
      await this.prisma.userSettings.update({
        where: { userId },
        data: { panicMuteUntil: null },
      });
      return false;
    }
    return true;
  }

  async isCloseFriendOf(ownerId: string, friendId: string) {
    const row = await this.prisma.closeFriend.findFirst({
      where: { ownerId, friendId },
    });
    return Boolean(row);
  }

  async panicMute(userId: string, hours = 24) {
    const h = Math.min(72, Math.max(1, hours));
    await this.prisma.userSettings.upsert({
      where: { userId },
      create: {
        userId,
        panicMuteUntil: new Date(Date.now() + h * 3600_000),
      },
      update: {
        panicMuteUntil: new Date(Date.now() + h * 3600_000),
      },
    });
    return { panicMuteUntil: new Date(Date.now() + h * 3600_000) };
  }

  async clearPanicMute(userId: string) {
    await this.prisma.userSettings.updateMany({
      where: { userId },
      data: { panicMuteUntil: null },
    });
    return { cleared: true as const };
  }

  async createReport(
    reporterId: string,
    dto: {
      targetType: ReportTargetType;
      targetId: string;
      reason: ReportReason;
      details?: string;
    },
  ) {
    let reportedUserId: string | null = null;
    let postId: string | null = null;

    if (dto.targetType === 'USER') {
      reportedUserId = dto.targetId;
    } else if (dto.targetType === 'POST' || dto.targetType === 'REEL') {
      const post = await this.prisma.post.findUnique({
        where: { id: dto.targetId },
      });
      if (!post) throw new NotFoundException('Content not found');
      reportedUserId = post.userId;
      postId = post.id;
    } else if (dto.targetType === 'COMMENT') {
      const c = await this.prisma.comment.findUnique({
        where: { id: dto.targetId },
      });
      if (!c) throw new NotFoundException('Comment not found');
      reportedUserId = c.userId;
      postId = c.postId;
    } else if (dto.targetType === 'STORY') {
      const s = await this.prisma.story.findUnique({
        where: { id: dto.targetId },
      });
      if (!s) throw new NotFoundException('Story not found');
      reportedUserId = s.userId;
    }

    const report = await this.prisma.report.create({
      data: {
        reporterId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        reportedUserId,
        postId,
        reason: dto.reason,
        details: dto.details?.trim() || null,
        updatedAt: new Date(),
      },
    });
    return {
      id: report.id,
      caseId: report.caseId,
      status: report.status,
      createdAt: report.createdAt,
    };
  }

  async myReports(reporterId: string) {
    return this.prisma.report.findMany({
      where: { reporterId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  isModerator(userId: string): boolean {
    const raw = process.env.MODERATOR_USER_IDS ?? '';
    if (!raw.trim()) return true; // MVP: any auth user can review
    return raw.split(',').map((s) => s.trim()).includes(userId);
  }

  async queue(viewerId: string) {
    if (!this.isModerator(viewerId)) {
      throw new BadRequestException('Not a moderator');
    }
    return this.prisma.report.findMany({
      where: { status: { in: [ReportStatus.OPEN, ReportStatus.REVIEWING] } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  }

  async resolve(
    viewerId: string,
    reportId: string,
    dto: { status: ReportStatus; reviewerNote?: string },
  ) {
    if (!this.isModerator(viewerId)) {
      throw new BadRequestException('Not a moderator');
    }
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
    });
    if (!report) throw new NotFoundException('Report not found');

    if (
      dto.status === ReportStatus.ACTIONED &&
      report.reportedUserId &&
      (report.targetType === ReportTargetType.USER ||
        report.reason === ReportReason.HARASSMENT)
    ) {
      await this.prisma.user.update({
        where: { id: report.reportedUserId },
        data: { status: UserStatus.SUSPENDED },
      });
    }

    return this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        reviewerNote: dto.reviewerNote?.trim() || null,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }
}
