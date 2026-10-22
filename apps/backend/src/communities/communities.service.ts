import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, UserStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const userCard = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

const IMAGE_URL = /^(https:\/\/[^\s]+|\/uploads\/[^\s]+)$/i;

export function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Campus communities: one group per college. Anyone can find and join;
 * posts live only inside the community and only members can read or post.
 */
@Injectable()
export class CommunitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async blockedIds(viewerId: string) {
    const rows = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    });
    return rows.map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId));
  }

  private async withViewer(
    viewerId: string,
    rows: {
      id: string;
      slug: string;
      name: string;
      city: string | null;
      description: string | null;
      kind: string;
      _count: { members: number; posts: number };
    }[],
  ) {
    const mine = rows.length
      ? await this.prisma.communityMember.findMany({
          where: { userId: viewerId, communityId: { in: rows.map((r) => r.id) } },
          select: { communityId: true, role: true },
        })
      : [];
    const role = new Map(mine.map((m) => [m.communityId, m.role]));
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      city: r.city,
      description: r.description,
      kind: r.kind,
      membersCount: r._count.members,
      postsCount: r._count.posts,
      joined: role.has(r.id),
      role: role.get(r.id) ?? null,
    }));
  }

  async search(viewerId: string, q?: string) {
    const term = q?.trim();
    const rows = await this.prisma.community.findMany({
      where: term
        ? {
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { city: { contains: term, mode: 'insensitive' } },
              { slug: { contains: slugify(term) || term } },
            ],
          }
        : {},
      orderBy: term ? { name: 'asc' } : { members: { _count: 'desc' } },
      take: 30,
      include: { _count: { select: { members: true, posts: true } } },
    });
    return this.withViewer(viewerId, rows);
  }

  async mine(viewerId: string) {
    const rows = await this.prisma.community.findMany({
      where: { members: { some: { userId: viewerId } } },
      orderBy: { name: 'asc' },
      include: { _count: { select: { members: true, posts: true } } },
    });
    return this.withViewer(viewerId, rows);
  }

  /**
   * "From your college": active members who share at least one community
   * with the viewer and whom the viewer doesn't follow yet (onboarding and
   * suggestions). Most recent joiners first.
   */
  async classmates(viewerId: string, limit = 20) {
    const mine = await this.prisma.communityMember.findMany({
      where: { userId: viewerId },
      select: { communityId: true, community: { select: { name: true, slug: true } } },
    });
    if (!mine.length) return [];
    const nameById = new Map(mine.map((m) => [m.communityId, m.community]));
    const rows = await this.prisma.communityMember.findMany({
      where: {
        communityId: { in: mine.map((m) => m.communityId) },
        userId: { not: viewerId },
        user: {
          status: UserStatus.ACTIVE,
          followers: { none: { followerId: viewerId } },
        },
      },
      orderBy: { joinedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 50) * 2,
      select: { communityId: true, user: { select: userCard } },
    });
    const seen = new Set<string>();
    const out: Array<{
      id: string;
      username: string;
      fullName: string | null;
      avatarUrl: string | null;
      isFollowing: false;
      isOwnProfile: false;
      community: { name: string; slug: string } | null;
    }> = [];
    for (const r of rows) {
      if (seen.has(r.user.id)) continue;
      seen.add(r.user.id);
      out.push({
        ...r.user,
        isFollowing: false,
        isOwnProfile: false,
        community: nameById.get(r.communityId) ?? null,
      });
      if (out.length >= limit) break;
    }
    return out;
  }

  /** Communities a user belongs to (for a campus badge on profiles). */
  async ofUser(username: string) {
    const rows = await this.prisma.community.findMany({
      where: {
        members: {
          some: { user: { username: username.toLowerCase(), status: UserStatus.ACTIVE } },
        },
      },
      orderBy: { name: 'asc' },
      take: 3,
      select: { slug: true, name: true },
    });
    return rows;
  }

  async create(
    userId: string,
    input: { name?: string; city?: string; description?: string },
  ) {
    const name = input.name?.trim().replace(/\s+/g, ' ').slice(0, 80) ?? '';
    if (name.length < 3) {
      throw new BadRequestException('Give the college its full name');
    }
    const slug = slugify(name);
    if (!slug) throw new BadRequestException('Name needs letters or numbers');
    const existing = await this.prisma.community.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException(`${existing.name} already exists — join it instead`);
    }
    // Light anti-spam: a person can start at most 3 campuses.
    const started = await this.prisma.community.count({ where: { createdById: userId } });
    if (started >= 3) {
      throw new ForbiddenException('You can start up to 3 communities');
    }
    const community = await this.prisma.community.create({
      data: {
        slug,
        name,
        city: input.city?.trim().slice(0, 60) || null,
        description: input.description?.trim().slice(0, 280) || null,
        createdById: userId,
        members: { create: { userId, role: 'ADMIN' } },
      },
    });
    return this.detail(userId, community.slug);
  }

  async detail(viewerId: string, slug: string) {
    const c = await this.prisma.community.findUnique({
      where: { slug },
      include: { _count: { select: { members: true, posts: true } } },
    });
    if (!c) throw new NotFoundException('Community not found');
    const [withViewer] = await this.withViewer(viewerId, [c]);
    const faces = await this.prisma.communityMember.findMany({
      where: { communityId: c.id, user: { status: UserStatus.ACTIVE } },
      orderBy: { joinedAt: 'desc' },
      take: 5,
      select: { user: { select: userCard } },
    });
    return { ...withViewer, recentMembers: faces.map((f) => f.user) };
  }

  private async requireCommunity(slug: string) {
    const c = await this.prisma.community.findUnique({ where: { slug } });
    if (!c) throw new NotFoundException('Community not found');
    return c;
  }

  private async requireMember(userId: string, communityId: string) {
    const m = await this.prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
    if (!m) throw new ForbiddenException('Join the community to see and share posts');
    return m;
  }

  async join(userId: string, slug: string) {
    const c = await this.requireCommunity(slug);
    await this.prisma.communityMember.upsert({
      where: { communityId_userId: { communityId: c.id, userId } },
      create: { communityId: c.id, userId },
      update: {},
    });
    return this.detail(userId, slug);
  }

  async leave(userId: string, slug: string) {
    const c = await this.requireCommunity(slug);
    await this.prisma.communityMember.deleteMany({
      where: { communityId: c.id, userId },
    });
    return this.detail(userId, slug);
  }

  /** The person who started a community can remove it (and its posts). */
  async remove(userId: string, slug: string) {
    const c = await this.requireCommunity(slug);
    if (c.createdById !== userId) {
      throw new ForbiddenException('Only the person who started it can delete it');
    }
    await this.prisma.community.delete({ where: { id: c.id } });
    return { deleted: true as const };
  }

  async posts(viewerId: string, slug: string, cursor?: string) {
    const c = await this.requireCommunity(slug);
    await this.requireMember(viewerId, c.id);
    const blocked = await this.blockedIds(viewerId);
    const cursorRow = cursor
      ? await this.prisma.communityPost.findUnique({
          where: { id: cursor },
          select: { id: true, createdAt: true, communityId: true },
        })
      : null;
    const rows = await this.prisma.communityPost.findMany({
      where: {
        communityId: c.id,
        authorId: { notIn: blocked },
        author: { status: UserStatus.ACTIVE },
        ...(cursorRow && cursorRow.communityId === c.id
          ? {
              OR: [
                { createdAt: { lt: cursorRow.createdAt } },
                { createdAt: cursorRow.createdAt, id: { lt: cursorRow.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 21,
      include: {
        author: { select: userCard },
        _count: { select: { likes: true } },
        likes: { where: { userId: viewerId }, select: { id: true } },
      },
    });
    const page = rows.slice(0, 20);
    const myRole = (
      await this.prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId: c.id, userId: viewerId } },
        select: { role: true },
      })
    )?.role;
    return {
      items: page.map((p) => this.toPostDto(p, viewerId, myRole === 'ADMIN')),
      nextCursor: rows.length > 20 ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  private toPostDto(
    p: {
      id: string;
      text: string;
      imageUrl: string | null;
      createdAt: Date;
      authorId: string;
      author: { id: string; username: string; fullName: string | null; avatarUrl: string | null };
      _count: { likes: number };
      likes: { id: string }[];
    },
    viewerId: string,
    isAdmin: boolean,
  ) {
    return {
      id: p.id,
      text: p.text,
      imageUrl: p.imageUrl,
      createdAt: p.createdAt,
      author: p.author,
      likesCount: p._count.likes,
      likedByViewer: p.likes.length > 0,
      canDelete: p.authorId === viewerId || isAdmin,
    };
  }

  async createPost(
    userId: string,
    slug: string,
    input: { text?: string; imageUrl?: string },
  ) {
    const c = await this.requireCommunity(slug);
    await this.requireMember(userId, c.id);
    const text = input.text?.trim().slice(0, 2000) ?? '';
    const imageUrl = input.imageUrl?.trim() || null;
    if (!text && !imageUrl) throw new BadRequestException('Write something');
    if (imageUrl && !IMAGE_URL.test(imageUrl)) {
      throw new BadRequestException('Invalid image');
    }
    const p = await this.prisma.communityPost.create({
      data: { communityId: c.id, authorId: userId, text, imageUrl },
      include: {
        author: { select: userCard },
        _count: { select: { likes: true } },
        likes: { where: { userId }, select: { id: true } },
      },
    });
    void this.prisma.communityMember
      .findMany({
        where: { communityId: c.id, userId: { not: userId } },
        select: { userId: true },
        take: 1000,
      })
      .then((members) =>
        this.notifications.fanout({
          recipientIds: members.map((m) => m.userId),
          actorId: userId,
          type: NotificationType.COMMUNITY_POST,
          link: `/communities/${c.slug}`,
          preview: `${c.name}: ${text || '📷 Photo'}`.slice(0, 140),
        }),
      )
      .catch(() => undefined);
    return this.toPostDto(p, userId, false);
  }

  async deletePost(userId: string, postId: string) {
    const p = await this.prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, authorId: true, communityId: true },
    });
    if (!p) throw new NotFoundException('Post not found');
    if (p.authorId !== userId) {
      const m = await this.prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId: p.communityId, userId } },
        select: { role: true },
      });
      if (m?.role !== 'ADMIN') throw new ForbiddenException('Not allowed');
    }
    await this.prisma.communityPost.delete({ where: { id: postId } });
    return { deleted: true as const };
  }

  async like(userId: string, postId: string, on: boolean) {
    const p = await this.prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, communityId: true },
    });
    if (!p) throw new NotFoundException('Post not found');
    await this.requireMember(userId, p.communityId);
    if (on) {
      await this.prisma.communityPostLike.upsert({
        where: { postId_userId: { postId, userId } },
        create: { postId, userId },
        update: {},
      });
    } else {
      await this.prisma.communityPostLike.deleteMany({ where: { postId, userId } });
    }
    const likesCount = await this.prisma.communityPostLike.count({ where: { postId } });
    return { liked: on, likesCount };
  }
}
