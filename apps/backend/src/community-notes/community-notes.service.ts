import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PostsService } from '../posts/posts.service';

const MIN_HELPFUL = 3;
const RATIO = 0.7;
const DAILY_LIMIT = 5;

export type NoteStatus = 'NEEDS_RATINGS' | 'SHOWN' | 'NOT_HELPFUL';

@Injectable()
export class CommunityNotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
  ) {}

  private async postOwner(postId: string) {
    const p = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { userId: true },
    });
    if (!p) throw new NotFoundException('Post not found');
    return p.userId;
  }

  async list(viewerId: string, postId: string) {
    await this.posts.assertVisiblePost(viewerId, postId);
    const ownerId = await this.postOwner(postId);
    const notes = await this.prisma.communityNote.findMany({
      where: { postId },
      orderBy: [{ helpfulCount: 'desc' }, { createdAt: 'asc' }],
      take: 50,
      select: {
        id: true,
        authorId: true,
        text: true,
        sourceUrl: true,
        status: true,
        helpfulCount: true,
        notHelpfulCount: true,
        createdAt: true,
        ratings: { where: { userId: viewerId }, select: { helpful: true } },
      },
    });
    const visible = notes.filter(
      (n) => n.status !== 'NOT_HELPFUL' || n.authorId === viewerId,
    );
    const isPostAuthor = ownerId === viewerId;
    const mine = notes.find((n) => n.authorId === viewerId);
    return {
      isPostAuthor,
      canWrite: !isPostAuthor && !mine,
      notes: visible.map((n) => ({
        id: n.id,
        text: n.text,
        sourceUrl: n.sourceUrl,
        status: n.status as NoteStatus,
        helpfulCount: n.helpfulCount,
        notHelpfulCount: n.notHelpfulCount,
        createdAt: n.createdAt,
        isMine: n.authorId === viewerId,
        myRating: n.ratings[0] ? n.ratings[0].helpful : null,
        canRate: !isPostAuthor && n.authorId !== viewerId,
      })),
    };
  }

  async create(
    viewerId: string,
    postId: string,
    body: { text?: unknown; sourceUrl?: unknown },
  ) {
    await this.posts.assertVisiblePost(viewerId, postId);
    const ownerId = await this.postOwner(postId);
    if (ownerId === viewerId) {
      throw new ForbiddenException("You can't add a note to your own post");
    }
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (text.length < 10 || text.length > 500) {
      throw new BadRequestException('Notes must be 10–500 characters');
    }
    let sourceUrl: string | null = null;
    if (typeof body?.sourceUrl === 'string' && body.sourceUrl.trim()) {
      const raw = body.sourceUrl.trim().slice(0, 500);
      try {
        const u = new URL(raw);
        if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error();
        sourceUrl = u.toString();
      } catch {
        throw new BadRequestException('Source must be a valid http(s) link');
      }
    }
    const recent = await this.prisma.communityNote.count({
      where: {
        authorId: viewerId,
        createdAt: { gte: new Date(Date.now() - 24 * 3600_000) },
      },
    });
    if (recent >= DAILY_LIMIT) {
      throw new BadRequestException('You can write up to 5 notes a day');
    }
    const existing = await this.prisma.communityNote.findUnique({
      where: { postId_authorId: { postId, authorId: viewerId } },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException('You already wrote a note on this post');
    }
    const note = await this.prisma.communityNote.create({
      data: { postId, authorId: viewerId, text, sourceUrl },
      select: { id: true },
    });
    return { id: note.id, status: 'NEEDS_RATINGS' as NoteStatus };
  }

  async rate(viewerId: string, noteId: string, helpful: unknown) {
    const note = await this.prisma.communityNote.findUnique({
      where: { id: noteId },
      select: { id: true, postId: true, authorId: true },
    });
    if (!note) throw new NotFoundException('Note not found');
    await this.posts.assertVisiblePost(viewerId, note.postId);
    if (note.authorId === viewerId) {
      throw new ForbiddenException("You can't rate your own note");
    }
    const ownerId = await this.postOwner(note.postId);
    if (ownerId === viewerId) {
      throw new ForbiddenException("You can't rate notes on your own post");
    }
    if (helpful === null) {
      await this.prisma.communityNoteRating.deleteMany({
        where: { noteId, userId: viewerId },
      });
    } else if (typeof helpful === 'boolean') {
      await this.prisma.communityNoteRating.upsert({
        where: { noteId_userId: { noteId, userId: viewerId } },
        create: { noteId, userId: viewerId, helpful },
        update: { helpful },
      });
    } else {
      throw new BadRequestException('helpful must be true, false or null');
    }
    return this.recompute(note.id, note.authorId);
  }

  /**
   * A note is shown once ≥3 people rate it helpful with ≥70% agreement AND at
   * least one helpful rater doesn't follow the note's author (a light
   * "different perspectives" check so one friend group can't push a note).
   */
  private async recompute(noteId: string, authorId: string) {
    const ratings = await this.prisma.communityNoteRating.findMany({
      where: { noteId },
      select: { userId: true, helpful: true },
    });
    const helpfulIds = ratings.filter((r) => r.helpful).map((r) => r.userId);
    const helpfulCount = helpfulIds.length;
    const notHelpfulCount = ratings.length - helpfulCount;
    const total = ratings.length;
    let status: NoteStatus = 'NEEDS_RATINGS';
    if (helpfulCount >= MIN_HELPFUL && helpfulCount / total >= RATIO) {
      const followers = await this.prisma.follow.count({
        where: { followingId: authorId, followerId: { in: helpfulIds } },
      });
      if (followers < helpfulCount) status = 'SHOWN';
    } else if (notHelpfulCount >= MIN_HELPFUL && notHelpfulCount / total >= RATIO) {
      status = 'NOT_HELPFUL';
    }
    await this.prisma.communityNote.update({
      where: { id: noteId },
      data: { helpfulCount, notHelpfulCount, status },
    });
    return { id: noteId, status, helpfulCount, notHelpfulCount };
  }

  async remove(viewerId: string, noteId: string) {
    const note = await this.prisma.communityNote.findUnique({
      where: { id: noteId },
      select: { authorId: true },
    });
    if (!note) throw new NotFoundException('Note not found');
    if (note.authorId !== viewerId) {
      throw new ForbiddenException('Only the note author can delete it');
    }
    await this.prisma.communityNote.delete({ where: { id: noteId } });
    return { ok: true as const };
  }
}
