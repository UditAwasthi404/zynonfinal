import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WaveExtrasService {
  constructor(private readonly prisma: PrismaService) {}

  /** Wave 12 — opt-in AI caption suggestions (deterministic stub). */
  suggestCaption(input: {
    location?: string;
    hashtags?: string[];
    mood?: string;
  }) {
    const bits: string[] = [];
    if (input.mood?.trim()) bits.push(input.mood.trim());
    if (input.location?.trim()) bits.push(`at ${input.location.trim()}`);
    const tags = (input.hashtags ?? [])
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean)
      .slice(0, 5);
    const tagStr = tags.map((t) => `#${t}`).join(' ');
    const base =
      bits.length > 0
        ? bits.join(' · ')
        : 'A moment worth sharing';
    return {
      suggestions: [
        `${base}. ${tagStr}`.trim(),
        `${base} — captured in the moment. ${tagStr}`.trim(),
        `Living for this${input.location ? ` in ${input.location}` : ''}. ${tagStr}`.trim(),
      ].map((s) => s.replace(/\s+/g, ' ').trim()),
      labeledAi: true as const,
    };
  }

  /** Wave 8 — QR / nametag payload for a username. */
  async profileQr(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase().trim() },
      select: {
        id: true,
        username: true,
        fullName: true,
        avatarUrl: true,
        verifiedAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    const deepLink = `zynon://user/${user.username}`;
    const webPath = `/u/${user.username}`;
    return {
      ...user,
      verified: Boolean(user.verifiedAt),
      deepLink,
      webPath,
      qrPayload: deepLink,
    };
  }

  async requestVerification(userId: string) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { verificationRequestedAt: new Date() },
      select: {
        id: true,
        username: true,
        verificationRequestedAt: true,
        verifiedAt: true,
      },
    });
    return {
      requested: true as const,
      verificationRequestedAt: user.verificationRequestedAt,
      verified: Boolean(user.verifiedAt),
    };
  }

  async listShop(userId: string, ownerUsername?: string) {
    let ownerId = userId;
    if (ownerUsername) {
      const u = await this.prisma.user.findUnique({
        where: { username: ownerUsername.toLowerCase().trim() },
        select: { id: true },
      });
      if (!u) throw new NotFoundException('User not found');
      ownerId = u.id;
    }
    const items = await this.prisma.shopProduct.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { items };
  }

  async createShopProduct(
    userId: string,
    body: {
      title?: string;
      description?: string;
      priceCents?: number;
      currency?: string;
      imageUrl?: string;
      url?: string;
    },
  ) {
    const title = body.title?.trim();
    if (!title) throw new BadRequestException('title required');
    const priceCents = Number(body.priceCents ?? 0);
    if (!Number.isFinite(priceCents) || priceCents < 0) {
      throw new BadRequestException('invalid priceCents');
    }
    const item = await this.prisma.shopProduct.create({
      data: {
        userId,
        title,
        description: body.description?.trim() || null,
        priceCents: Math.floor(priceCents),
        currency: (body.currency ?? 'USD').slice(0, 8),
        imageUrl: body.imageUrl?.trim() || null,
        url: body.url?.trim() || null,
      },
    });
    return item;
  }

  async deleteShopProduct(userId: string, productId: string) {
    const existing = await this.prisma.shopProduct.findUnique({
      where: { id: productId },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Product not found');
    }
    await this.prisma.shopProduct.delete({ where: { id: productId } });
    return { deleted: true as const };
  }

  /** Wave 10 — distinct places from recent posts (map shell). */
  async mapPlaces(viewerId: string, limit = 40) {
    const rows = await this.prisma.post.findMany({
      where: {
        location: { not: null },
        archivedAt: null,
        scheduledAt: null,
        followersOnly: false,
        user: {
          status: 'ACTIVE',
          isPrivate: false,
          NOT: {
            OR: [
              { blocksReceived: { some: { blockerId: viewerId } } },
              { blocksCreated: { some: { blockedId: viewerId } } },
            ],
          },
        },
      },
      select: { location: true, imageUrl: true, id: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const seen = new Map<
      string,
      { name: string; coverUrl: string; postId: string; count: number }
    >();
    for (const row of rows) {
      const name = row.location?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const prev = seen.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        seen.set(key, {
          name,
          coverUrl: row.imageUrl,
          postId: row.id,
          count: 1,
        });
      }
      if (seen.size >= limit) break;
    }
    return { places: [...seen.values()] };
  }

  /** Wave 10 — reel template catalog. */
  reelTemplates() {
    return {
      templates: [
        {
          id: 'day-in-life',
          title: 'Day in the life',
          durationSec: 30,
          beats: ['Morning', 'Work', 'Evening'],
        },
        {
          id: 'before-after',
          title: 'Before & after',
          durationSec: 15,
          beats: ['Before', 'After'],
        },
        {
          id: 'quick-tip',
          title: 'Quick tip',
          durationSec: 20,
          beats: ['Hook', 'Tip', 'CTA'],
        },
        {
          id: 'soundtrack',
          title: 'Soundtrack moment',
          durationSec: 25,
          beats: ['Setup', 'Drop'],
        },
      ],
    };
  }
}
