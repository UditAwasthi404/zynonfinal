import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, UserStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PostsService } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';

const userSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

type Reason =
  | { kind: 'both_liked' }
  | { kind: 'liked_by'; username: string }
  | { kind: 'both_follow'; username: string }
  | { kind: 'shared_tag'; tag: string };

const WINDOW_DAYS = 60;

@Injectable()
export class BlendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async isMutual(a: string, b: string) {
    const n = await this.prisma.follow.count({
      where: {
        OR: [
          { followerId: a, followingId: b },
          { followerId: b, followingId: a },
        ],
      },
    });
    return n === 2;
  }

  private async blocked(a: string, b: string) {
    const n = await this.prisma.block.count({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
    return n > 0;
  }

  private toDto(
    b: {
      id: string;
      status: string;
      createdAt: Date;
      acceptedAt: Date | null;
      inviterId: string;
      inviter: { id: string; username: string; fullName: string | null; avatarUrl: string | null };
      invitee: { id: string; username: string; fullName: string | null; avatarUrl: string | null };
    },
    viewerId: string,
  ) {
    const outgoing = b.inviterId === viewerId;
    return {
      id: b.id,
      status: b.status,
      direction: outgoing ? ('outgoing' as const) : ('incoming' as const),
      partner: outgoing ? b.invitee : b.inviter,
      createdAt: b.createdAt,
      acceptedAt: b.acceptedAt,
    };
  }

  async list(viewerId: string) {
    const rows = await this.prisma.blend.findMany({
      where: {
        OR: [{ inviterId: viewerId }, { inviteeId: viewerId }],
        status: { in: ['PENDING', 'ACTIVE'] },
      },
      orderBy: { updatedAt: 'desc' },
      include: { inviter: { select: userSelect }, invitee: { select: userSelect } },
    });
    const items = rows.map((r) => this.toDto(r, viewerId));
    const active = await Promise.all(
      items
        .filter((i) => i.status === 'ACTIVE')
        .map(async (i) => ({ ...i, match: await this.tasteMatch(viewerId, i.partner.id) })),
    );
    return {
      active,
      incoming: items.filter((i) => i.status === 'PENDING' && i.direction === 'incoming'),
      outgoing: items.filter((i) => i.status === 'PENDING' && i.direction === 'outgoing'),
    };
  }

  /** Mutual followers you don't already have a Blend (or pending invite) with. */
  async candidates(viewerId: string) {
    const [following, followers, existing] = await Promise.all([
      this.prisma.follow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
      this.prisma.follow.findMany({ where: { followingId: viewerId }, select: { followerId: true } }),
      this.prisma.blend.findMany({
        where: {
          OR: [{ inviterId: viewerId }, { inviteeId: viewerId }],
          status: { in: ['PENDING', 'ACTIVE'] },
        },
        select: { inviterId: true, inviteeId: true },
      }),
    ]);
    const followerSet = new Set(followers.map((f) => f.followerId));
    const taken = new Set(existing.flatMap((e) => [e.inviterId, e.inviteeId]));
    const ids = following
      .map((f) => f.followingId)
      .filter((id) => followerSet.has(id) && !taken.has(id));
    if (!ids.length) return [];
    return this.prisma.user.findMany({
      where: { id: { in: ids }, status: UserStatus.ACTIVE },
      select: userSelect,
      orderBy: { username: 'asc' },
      take: 100,
    });
  }

  async invite(viewerId: string, username: string) {
    const target = await this.prisma.user.findFirst({
      where: { username: username.trim().toLowerCase(), status: UserStatus.ACTIVE },
      select: { id: true, username: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (target.id === viewerId) throw new BadRequestException('You can’t blend with yourself');
    if (await this.blocked(viewerId, target.id)) throw new ForbiddenException('Not allowed');
    if (!(await this.isMutual(viewerId, target.id))) {
      throw new ForbiddenException('You can only Blend with people you follow who follow you back');
    }
    const existing = await this.prisma.blend.findFirst({
      where: {
        OR: [
          { inviterId: viewerId, inviteeId: target.id },
          { inviterId: target.id, inviteeId: viewerId },
        ],
      },
    });
    if (existing?.status === 'ACTIVE') return { id: existing.id, status: 'ACTIVE' };
    if (existing?.status === 'PENDING' && existing.inviterId === target.id) {
      return this.accept(viewerId, existing.id);
    }
    if (existing?.status === 'PENDING') return { id: existing.id, status: 'PENDING' };
    const blend = existing
      ? await this.prisma.blend.update({
          where: { id: existing.id },
          data: { inviterId: viewerId, inviteeId: target.id, status: 'PENDING', acceptedAt: null },
        })
      : await this.prisma.blend.create({
          data: { inviterId: viewerId, inviteeId: target.id },
        });
    void this.notifications
      .create({
        recipientId: target.id,
        actorId: viewerId,
        type: NotificationType.BLEND_INVITE,
        link: '/blend',
        preview: 'invited you to a Blend',
      })
      .catch(() => undefined);
    return { id: blend.id, status: blend.status };
  }

  private async mine(viewerId: string, id: string) {
    const b = await this.prisma.blend.findUnique({ where: { id } });
    if (!b || (b.inviterId !== viewerId && b.inviteeId !== viewerId)) {
      throw new NotFoundException('Blend not found');
    }
    return b;
  }

  async accept(viewerId: string, id: string) {
    const b = await this.mine(viewerId, id);
    if (b.inviteeId !== viewerId) throw new ForbiddenException('Only the invited person can accept');
    if (b.status === 'ACTIVE') return { id: b.id, status: 'ACTIVE' };
    if (b.status !== 'PENDING') throw new BadRequestException('This invite is no longer open');
    const u = await this.prisma.blend.update({
      where: { id },
      data: { status: 'ACTIVE', acceptedAt: new Date() },
    });
    return { id: u.id, status: u.status };
  }

  async decline(viewerId: string, id: string) {
    const b = await this.mine(viewerId, id);
    if (b.inviteeId !== viewerId) throw new ForbiddenException('Only the invited person can decline');
    await this.prisma.blend.update({ where: { id }, data: { status: 'DECLINED' } });
    return { ok: true };
  }

  /** Leave an active Blend, or cancel an invite you sent. */
  async leave(viewerId: string, id: string) {
    await this.mine(viewerId, id);
    await this.prisma.blend.delete({ where: { id } });
    return { ok: true };
  }

  private async signals(userId: string, since: Date) {
    const [likes, follows] = await Promise.all([
      this.prisma.like.findMany({
        where: { userId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 300,
        select: {
          postId: true,
          post: {
            select: {
              userId: true,
              hashtags: { select: { hashtag: { select: { name: true } } } },
            },
          },
        },
      }),
      this.prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
        take: 2000,
      }),
    ]);
    const tags = new Map<string, number>();
    const authors = new Set<string>();
    for (const l of likes) {
      authors.add(l.post.userId);
      for (const h of l.post.hashtags) {
        tags.set(h.hashtag.name, (tags.get(h.hashtag.name) ?? 0) + 1);
      }
    }
    return {
      liked: new Set(likes.map((l) => l.postId)),
      likedAuthors: authors,
      tags,
      follows: new Set(follows.map((f) => f.followingId)),
    };
  }

  /** 0–100: overlap of who you follow, whose posts you like and the tags you like. */
  async tasteMatch(a: string, b: string) {
    const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
    const [sa, sb] = await Promise.all([this.signals(a, since), this.signals(b, since)]);
    return this.match(sa, sb, a, b);
  }

  private match(
    sa: Awaited<ReturnType<BlendsService['signals']>>,
    sb: Awaited<ReturnType<BlendsService['signals']>>,
    a: string,
    b: string,
  ) {
    const setA = new Set<string>([
      ...[...sa.follows].filter((x) => x !== b).map((x) => `u:${x}`),
      ...[...sa.likedAuthors].filter((x) => x !== b && x !== a).map((x) => `u:${x}`),
      ...[...sa.tags.keys()].map((t) => `t:${t}`),
    ]);
    const setB = new Set<string>([
      ...[...sb.follows].filter((x) => x !== a).map((x) => `u:${x}`),
      ...[...sb.likedAuthors].filter((x) => x !== a && x !== b).map((x) => `u:${x}`),
      ...[...sb.tags.keys()].map((t) => `t:${t}`),
    ]);
    if (!setA.size || !setB.size) return 0;
    let inter = 0;
    for (const x of setA) if (setB.has(x)) inter++;
    // Overlap relative to the smaller taste profile (Szymkiewicz–Simpson).
    // Floor the denominator so two people with one shared like don't read 100%.
    return Math.round((inter / Math.max(5, Math.min(setA.size, setB.size))) * 100);
  }

  async feed(viewerId: string, id: string, kind: 'all' | 'reels') {
    const b = await this.mine(viewerId, id);
    if (b.status !== 'ACTIVE') throw new BadRequestException('This Blend isn’t active yet');
    const partnerId = b.inviterId === viewerId ? b.inviteeId : b.inviterId;
    const [me, partner] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: viewerId }, select: userSelect }),
      this.prisma.user.findUnique({ where: { id: partnerId }, select: userSelect }),
    ]);
    if (!me || !partner) throw new NotFoundException('Blend not found');
    const since = new Date(Date.now() - WINDOW_DAYS * 86400_000);
    const [sa, sb] = await Promise.all([this.signals(viewerId, since), this.signals(partnerId, since)]);

    const scores = new Map<string, { score: number; reason: Reason }>();
    const bump = (postId: string, score: number, reason: Reason) => {
      const cur = scores.get(postId);
      if (!cur || cur.score < score) scores.set(postId, { score: (cur?.score ?? 0) * 0.3 + score, reason });
      else cur.score += score * 0.3;
    };
    for (const pid of sa.liked) {
      if (sb.liked.has(pid)) bump(pid, 6, { kind: 'both_liked' });
    }
    for (const pid of sb.liked) if (!sa.liked.has(pid)) bump(pid, 3, { kind: 'liked_by', username: partner.username });
    for (const pid of sa.liked) if (!sb.liked.has(pid)) bump(pid, 2.5, { kind: 'liked_by', username: me.username });

    const bothFollow = [...sa.follows].filter(
      (x) => sb.follows.has(x) && x !== viewerId && x !== partnerId,
    );
    const sharedTags = [...sa.tags.keys()]
      .filter((t) => sb.tags.has(t))
      .sort((x, y) => (sb.tags.get(y)! + sa.tags.get(y)!) - (sb.tags.get(x)! + sa.tags.get(x)!))
      .slice(0, 12);

    const reelFilter = kind === 'reels' ? { isReel: true } : {};
    const [fromAuthors, fromTags] = await Promise.all([
      bothFollow.length
        ? this.prisma.post.findMany({
            where: {
              userId: { in: bothFollow.slice(0, 300) },
              createdAt: { gte: since },
              archivedAt: null,
              scheduledAt: null,
              ...reelFilter,
            },
            orderBy: { createdAt: 'desc' },
            take: 120,
            select: { id: true, user: { select: { username: true } } },
          })
        : Promise.resolve([]),
      sharedTags.length
        ? this.prisma.postHashtag.findMany({
            where: {
              hashtag: { name: { in: sharedTags } },
              post: {
                createdAt: { gte: since },
                archivedAt: null,
                scheduledAt: null,
                userId: { notIn: [viewerId, partnerId] },
                ...reelFilter,
              },
            },
            take: 120,
            orderBy: { post: { createdAt: 'desc' } },
            select: { postId: true, hashtag: { select: { name: true } } },
          })
        : Promise.resolve([]),
    ]);
    for (const p of fromAuthors) bump(p.id, 3.5, { kind: 'both_follow', username: p.user.username });
    for (const h of fromTags) bump(h.postId, 2.8, { kind: 'shared_tag', tag: h.hashtag.name });

    const candidateIds = [...scores.keys()];
    const meta = await this.prisma.post.findMany({
      where: {
        id: { in: candidateIds },
        userId: { notIn: [viewerId, partnerId] },
        ...reelFilter,
      },
      select: { id: true, createdAt: true },
    });
    const now = Date.now();
    const ranked = meta
      .map((m) => {
        const s = scores.get(m.id)!;
        const ageDays = (now - m.createdAt.getTime()) / 86400_000;
        return { id: m.id, rank: s.score / (1 + ageDays / 10) };
      })
      .sort((x, y) => y.rank - x.rank)
      .slice(0, 60)
      .map((x) => x.id);
    const posts = await this.posts.listVisibleByIds(viewerId, ranked);
    return {
      id: b.id,
      me,
      partner,
      since: b.acceptedAt ?? b.createdAt,
      match: this.match(sa, sb, viewerId, partnerId),
      sharedTags: sharedTags.slice(0, 6),
      items: posts.slice(0, 40).map((post) => ({ post, reason: scores.get(post.id)!.reason })),
    };
  }
}
