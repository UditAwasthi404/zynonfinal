import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type PollInput = {
  question?: string;
  options?: string[];
  durationHours?: number;
};

export type StoredPoll = { question: string; options: string[]; endsAt: string };

export type PollSummary = {
  question: string;
  options: { text: string; votes: number }[];
  total: number;
  myVote: number | null;
  endsAt: string;
  closed: boolean;
};

const DURATIONS = [1, 6, 24, 72, 168];

@Injectable()
export class PostsPollsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Validate composer input → JSON stored on Post.poll. */
  normalize(input: PollInput | null | undefined): StoredPoll | null {
    if (!input) return null;
    const question = (input.question ?? '').trim();
    const options = (Array.isArray(input.options) ? input.options : [])
      .map((o) => String(o ?? '').trim())
      .filter(Boolean);
    if (!question) throw new BadRequestException('Poll question is required');
    if (question.length > 140) throw new BadRequestException('Poll question is too long');
    if (options.length < 2 || options.length > 4) {
      throw new BadRequestException('Polls need 2 to 4 options');
    }
    if (options.some((o) => o.length > 40)) {
      throw new BadRequestException('Poll options are limited to 40 characters');
    }
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
      throw new BadRequestException('Poll options must be different');
    }
    const hours = DURATIONS.includes(Number(input.durationHours))
      ? Number(input.durationHours)
      : 24;
    return {
      question,
      options,
      endsAt: new Date(Date.now() + hours * 3600_000).toISOString(),
    };
  }

  private parse(raw: Prisma.JsonValue | null): StoredPoll | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    if (typeof o.question !== 'string' || !Array.isArray(o.options)) return null;
    return {
      question: o.question,
      options: o.options.map(String),
      endsAt: typeof o.endsAt === 'string' ? o.endsAt : new Date(0).toISOString(),
    };
  }

  /** Poll summaries for a page of posts (posts without a poll are absent). */
  async summaries(viewerId: string, postIds: string[]) {
    const out = new Map<string, PollSummary>();
    if (!postIds.length) return out;
    const rows = await this.prisma.post.findMany({
      where: { id: { in: postIds }, NOT: { poll: { equals: Prisma.DbNull } } },
      select: { id: true, poll: true },
    });
    const polls = rows
      .map((r) => ({ id: r.id, poll: this.parse(r.poll) }))
      .filter((r): r is { id: string; poll: StoredPoll } => Boolean(r.poll));
    if (!polls.length) return out;
    const ids = polls.map((p) => p.id);
    const [counts, mine] = await Promise.all([
      this.prisma.postPollVote.groupBy({
        by: ['postId', 'option'],
        where: { postId: { in: ids } },
        _count: { _all: true },
      }),
      this.prisma.postPollVote.findMany({
        where: { postId: { in: ids }, userId: viewerId },
        select: { postId: true, option: true },
      }),
    ]);
    const mineMap = new Map(mine.map((m) => [m.postId, m.option]));
    for (const { id, poll } of polls) {
      const votes = poll.options.map(
        (_, i) =>
          counts.find((c) => c.postId === id && c.option === i)?._count._all ?? 0,
      );
      out.set(id, {
        question: poll.question,
        options: poll.options.map((text, i) => ({ text, votes: votes[i] })),
        total: votes.reduce((a, b) => a + b, 0),
        myVote: mineMap.get(id) ?? null,
        endsAt: poll.endsAt,
        closed: new Date(poll.endsAt).getTime() <= Date.now(),
      });
    }
    return out;
  }

  async results(viewerId: string, postId: string) {
    const m = await this.summaries(viewerId, [postId]);
    const s = m.get(postId);
    if (!s) throw new NotFoundException('This post has no poll');
    return s;
  }

  async vote(viewerId: string, postId: string, option: number) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { poll: true },
    });
    const poll = this.parse(post?.poll ?? null);
    if (!poll) throw new NotFoundException('This post has no poll');
    if (new Date(poll.endsAt).getTime() <= Date.now()) {
      throw new BadRequestException('This poll has ended');
    }
    if (!Number.isInteger(option) || option < 0 || option >= poll.options.length) {
      throw new BadRequestException('Invalid option');
    }
    try {
      await this.prisma.postPollVote.create({
        data: { postId, userId: viewerId, option },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('You already voted');
      }
      throw e;
    }
    return this.results(viewerId, postId);
  }
}
