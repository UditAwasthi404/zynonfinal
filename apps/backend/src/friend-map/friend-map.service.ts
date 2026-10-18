import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CITIES, CITY_BY_KEY } from './cities';

const AUDIENCES = new Set(['MUTUALS', 'CLOSE_FRIENDS']);
/** Sharing never lasts longer than a week; default one day. */
const MAX_HOURS = 24 * 7;

const userCard = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

@Injectable()
export class FriendMapService {
  constructor(private readonly prisma: PrismaService) {}

  cities() {
    return CITIES;
  }

  private view(p: { cityKey: string; audience: string; expiresAt: Date; updatedAt: Date } | null) {
    if (!p || p.expiresAt.getTime() <= Date.now()) return { ghost: true as const, city: null, audience: null, expiresAt: null };
    const city = CITY_BY_KEY.get(p.cityKey) ?? null;
    return {
      ghost: false as const,
      city,
      audience: p.audience,
      expiresAt: p.expiresAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  async me(userId: string) {
    const p = await this.prisma.mapPresence.findUnique({ where: { userId } });
    return this.view(p);
  }

  async share(userId: string, body: { cityKey?: string; audience?: string; hours?: number }) {
    const cityKey = String(body.cityKey ?? '');
    if (!CITY_BY_KEY.has(cityKey)) throw new BadRequestException('Pick a city from the list');
    const audience = AUDIENCES.has(String(body.audience)) ? String(body.audience) : 'MUTUALS';
    const hours = Math.max(1, Math.min(MAX_HOURS, Math.round(Number(body.hours) || 24)));
    const expiresAt = new Date(Date.now() + hours * 3600_000);
    const p = await this.prisma.mapPresence.upsert({
      where: { userId },
      create: { userId, cityKey, audience, expiresAt },
      update: { cityKey, audience, expiresAt },
    });
    return this.view(p);
  }

  /** Ghost mode: deletes the presence row entirely. */
  async ghost(userId: string) {
    await this.prisma.mapPresence.deleteMany({ where: { userId } });
    return this.view(null);
  }

  /**
   * Friends visible to `viewerId`: they opted in, haven't expired, aren't
   * blocked either way, and either (MUTUALS) follow each other or
   * (CLOSE_FRIENDS) have the viewer on their close friends list.
   */
  async friends(viewerId: string) {
    const [following, followers] = await Promise.all([
      this.prisma.follow.findMany({ where: { followerId: viewerId }, select: { followingId: true } }),
      this.prisma.follow.findMany({ where: { followingId: viewerId }, select: { followerId: true } }),
    ]);
    const followerSet = new Set(followers.map((f) => f.followerId));
    const mutualIds = following.map((f) => f.followingId).filter((id) => followerSet.has(id));
    const cfOwners = await this.prisma.closeFriend.findMany({
      where: { friendId: viewerId },
      select: { ownerId: true },
    });
    const cfSet = new Set(cfOwners.map((c) => c.ownerId));
    const candidateIds = [...new Set([...mutualIds, ...cfSet])].filter((id) => id !== viewerId);
    if (!candidateIds.length) return { friends: [] };

    const blocks = await this.prisma.block.findMany({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: { in: candidateIds } },
          { blockedId: viewerId, blockerId: { in: candidateIds } },
        ],
      },
      select: { blockerId: true, blockedId: true },
    });
    const blocked = new Set(blocks.map((b) => (b.blockerId === viewerId ? b.blockedId : b.blockerId)));
    const mutualSet = new Set(mutualIds);

    const rows = await this.prisma.mapPresence.findMany({
      where: { userId: { in: candidateIds.filter((id) => !blocked.has(id)) }, expiresAt: { gt: new Date() } },
      include: { user: { select: userCard } },
      orderBy: { updatedAt: 'desc' },
      take: 500,
    });
    const friends = rows
      .filter((r) => (r.audience === 'CLOSE_FRIENDS' ? cfSet.has(r.userId) : mutualSet.has(r.userId)))
      .map((r) => ({
        user: r.user,
        city: CITY_BY_KEY.get(r.cityKey) ?? null,
        updatedAt: r.updatedAt.toISOString(),
      }))
      .filter((f) => f.city);
    return { friends };
  }
}
