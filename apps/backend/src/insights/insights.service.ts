import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { istDayKey } from '../settings/quiet';

const IST_MS = 330 * 60_000;
const DAY_MS = 24 * 3600_000;
const CAP = 20_000;

type Ev = { userId: string; postId: string; at: Date };

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string, days = 30) {
    const d = [7, 30, 90].includes(days) ? days : 30;
    const since = new Date(Date.now() - d * 24 * 3600_000);

    const posts = await this.prisma.post.findMany({
      where: { userId, createdAt: { gte: since }, archivedAt: null },
      select: { id: true, isReel: true },
    });
    const postIds = posts.map((p) => p.id);

    const [likes, comments, saves, follows, profileViewsApprox] =
      await Promise.all([
        postIds.length
          ? this.prisma.like.count({
              where: { postId: { in: postIds }, createdAt: { gte: since } },
            })
          : 0,
        postIds.length
          ? this.prisma.comment.count({
              where: { postId: { in: postIds }, createdAt: { gte: since } },
            })
          : 0,
        postIds.length
          ? this.prisma.savedPost.count({
              where: { postId: { in: postIds }, createdAt: { gte: since } },
            })
          : 0,
        this.prisma.follow.count({
          where: { followingId: userId, createdAt: { gte: since } },
        }),
        // Approximate profile visits via follow requests + follows
        this.prisma.followRequest.count({
          where: { targetId: userId, createdAt: { gte: since } },
        }),
      ]);

    const reelsCount = posts.filter((p) => p.isReel).length;

    return {
      days: d,
      postsPublished: posts.length,
      reelsPublished: reelsCount,
      likes,
      comments,
      saves,
      newFollowers: follows,
      profileVisitsApprox: profileViewsApprox + follows,
      reachApprox: likes + comments + saves,
    };
  }

  async exportPack(userId: string, postId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, userId },
      include: {
        media: { orderBy: { sortOrder: 'asc' } },
        hashtags: { include: { hashtag: true } },
        userTags: {
          include: {
            user: { select: { username: true } },
          },
        },
      },
    });
    if (!post) throw new NotFoundException('Post not found');
    return {
      format: 'zynon-post-pack-v1',
      exportedAt: new Date().toISOString(),
      post: {
        id: post.id,
        caption: post.caption,
        altText: post.altText,
        location: post.location,
        mediaType: post.mediaType,
        imageUrl: post.imageUrl,
        media: post.media.map((m) => ({
          url: m.url,
          mediaType: m.mediaType,
          sortOrder: m.sortOrder,
        })),
        hashtags: post.hashtags.map((h) => h.hashtag.name),
        taggedUsernames: post.userTags.map((t) => t.user.username),
        isReel: post.isReel,
        audioTitle: post.audioTitle,
        distributionDial: post.distributionDial,
        createdAt: post.createdAt,
      },
    };
  }

  async setProfessional(userId: string, enabled: boolean) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { isProfessional: enabled },
    });
    return { isProfessional: enabled };
  }

  async updateBioLinks(
    userId: string,
    links: { title: string; url: string }[],
  ) {
    const cleaned = links
      .slice(0, 5)
      .map((l) => ({
        title: l.title.trim().slice(0, 40),
        url: l.url.trim().slice(0, 500),
      }))
      .filter((l) => l.title && /^https?:\/\//i.test(l.url));
    await this.prisma.user.update({
      where: { id: userId },
      data: { bioLinks: cleaned },
    });
    return { bioLinks: cleaned };
  }

  /** Record feed impressions (deduped per viewer/post/IST day; own posts ignored). */
  async recordViews(viewerId: string, rawIds: unknown) {
    const ids = Array.isArray(rawIds)
      ? [...new Set(rawIds.filter((x): x is string => typeof x === 'string' && x.length <= 40))].slice(0, 30)
      : [];
    if (!ids.length) return { ok: true as const, recorded: 0 };
    const posts = await this.prisma.post.findMany({
      where: { id: { in: ids }, userId: { not: viewerId } },
      select: { id: true },
    });
    if (!posts.length) return { ok: true as const, recorded: 0 };
    const dayKey = istDayKey();
    const res = await this.prisma.postView.createMany({
      data: posts.map((p) => ({ postId: p.id, viewerId, dayKey })),
      skipDuplicates: true,
    });
    return { ok: true as const, recorded: res.count };
  }

  /** Creator insights: views, reach, follower growth, top posts, best time to post. */
  async overview(userId: string, days = 30) {
    const d = [7, 30, 90].includes(days) ? days : 30;
    const now = Date.now();
    const since = new Date(now - d * DAY_MS);
    const prevSince = new Date(now - 2 * d * DAY_MS);
    const heatSince = new Date(now - 90 * DAY_MS);
    const earliest = new Date(Math.min(prevSince.getTime(), heatSince.getTime()));

    const posts = await this.prisma.post.findMany({
      where: { userId, archivedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 3000,
      select: { id: true, isReel: true, createdAt: true },
    });
    const postIds = posts.map((p) => p.id);
    const notSelf = { not: userId };

    const pull = async (
      kind: 'like' | 'comment' | 'save' | 'watch' | 'view',
    ): Promise<Ev[]> => {
      if (!postIds.length) return [];
      const where = { postId: { in: postIds } };
      switch (kind) {
        case 'like':
          return (
            await this.prisma.like.findMany({
              where: { ...where, userId: notSelf, createdAt: { gte: earliest } },
              select: { userId: true, postId: true, createdAt: true },
              take: CAP,
            })
          ).map((r) => ({ userId: r.userId, postId: r.postId, at: r.createdAt }));
        case 'comment':
          return (
            await this.prisma.comment.findMany({
              where: { ...where, userId: notSelf, createdAt: { gte: earliest } },
              select: { userId: true, postId: true, createdAt: true },
              take: CAP,
            })
          ).map((r) => ({ userId: r.userId, postId: r.postId, at: r.createdAt }));
        case 'save':
          return (
            await this.prisma.savedPost.findMany({
              where: { ...where, userId: notSelf, createdAt: { gte: earliest } },
              select: { userId: true, postId: true, createdAt: true },
              take: CAP,
            })
          ).map((r) => ({ userId: r.userId, postId: r.postId, at: r.createdAt }));
        case 'watch':
          return (
            await this.prisma.reelWatch.findMany({
              where: { ...where, userId: notSelf, watchedAt: { gte: earliest } },
              select: { userId: true, postId: true, watchedAt: true },
              take: CAP,
            })
          ).map((r) => ({ userId: r.userId, postId: r.postId, at: r.watchedAt }));
        case 'view':
          return (
            await this.prisma.postView.findMany({
              where: { ...where, viewerId: notSelf, createdAt: { gte: earliest } },
              select: { viewerId: true, postId: true, createdAt: true },
              take: CAP,
            })
          ).map((r) => ({ userId: r.viewerId, postId: r.postId, at: r.createdAt }));
      }
    };

    const [likes, comments, saves, watches, views, followerTotal, follows, prevFollows, firstView] =
      await Promise.all([
        pull('like'),
        pull('comment'),
        pull('save'),
        pull('watch'),
        pull('view'),
        this.prisma.follow.count({ where: { followingId: userId } }),
        this.prisma.follow.findMany({
          where: { followingId: userId, createdAt: { gte: since } },
          select: { createdAt: true },
          take: CAP,
        }),
        this.prisma.follow.count({
          where: { followingId: userId, createdAt: { gte: prevSince, lt: since } },
        }),
        this.prisma.postView.findFirst({
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        }),
      ]);

    const inCur = (e: Ev) => e.at >= since;
    const inPrev = (e: Ev) => e.at >= prevSince && e.at < since;
    const viewEvents = [...watches, ...views];
    const engageEvents = [...likes, ...comments, ...saves];
    const all = [...viewEvents, ...engageEvents];

    const cur = {
      views: viewEvents.filter(inCur).length,
      likes: likes.filter(inCur).length,
      comments: comments.filter(inCur).length,
      saves: saves.filter(inCur).length,
      reach: new Set(all.filter(inCur).map((e) => e.userId)).size,
    };
    const prev = {
      views: viewEvents.filter(inPrev).length,
      engagement:
        likes.filter(inPrev).length + comments.filter(inPrev).length + saves.filter(inPrev).length,
      reach: new Set(all.filter(inPrev).map((e) => e.userId)).size,
      newFollowers: prevFollows,
    };

    // Daily series (IST days).
    const dayKeyOf = (t: number) => new Date(t + IST_MS).toISOString().slice(0, 10);
    const keys: string[] = [];
    for (let i = d - 1; i >= 0; i--) keys.push(dayKeyOf(now - i * DAY_MS));
    const daily = new Map(keys.map((k) => [k, { day: k, views: 0, engagement: 0, follows: 0 }]));
    for (const e of viewEvents) if (inCur(e)) { const r = daily.get(dayKeyOf(e.at.getTime())); if (r) r.views++; }
    for (const e of engageEvents) if (inCur(e)) { const r = daily.get(dayKeyOf(e.at.getTime())); if (r) r.engagement++; }
    for (const f of follows) { const r = daily.get(dayKeyOf(f.createdAt.getTime())); if (r) r.follows++; }
    const dailyRows = [...daily.values()];
    // Follower total at the end of each day (walk back from today's total).
    let running = followerTotal;
    const followerSeries = dailyRows
      .slice()
      .reverse()
      .map((r) => {
        const row = { day: r.day, total: running };
        running -= r.follows;
        return row;
      })
      .reverse();

    // Top posts in the window.
    const score = new Map<string, { views: number; likes: number; comments: number; saves: number }>();
    const bump = (e: Ev, k: 'views' | 'likes' | 'comments' | 'saves') => {
      if (!inCur(e)) return;
      const r = score.get(e.postId) ?? { views: 0, likes: 0, comments: 0, saves: 0 };
      r[k]++;
      score.set(e.postId, r);
    };
    viewEvents.forEach((e) => bump(e, 'views'));
    likes.forEach((e) => bump(e, 'likes'));
    comments.forEach((e) => bump(e, 'comments'));
    saves.forEach((e) => bump(e, 'saves'));
    const ranked = [...score.entries()]
      .map(([id, r]) => ({ id, ...r, score: r.views + 3 * r.likes + 4 * r.comments + 5 * r.saves }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    const topMeta = ranked.length
      ? await this.prisma.post.findMany({
          where: { id: { in: ranked.map((r) => r.id) } },
          select: {
            id: true,
            imageUrl: true,
            mediaType: true,
            isReel: true,
            caption: true,
            createdAt: true,
            media: { orderBy: { sortOrder: 'asc' }, take: 1, select: { url: true, mediaType: true } },
          },
        })
      : [];
    const metaById = new Map(topMeta.map((m) => [m.id, m]));
    const topPosts = ranked.flatMap((r) => {
      const m = metaById.get(r.id);
      if (!m) return [];
      return [{
        ...r,
        imageUrl: m.media[0]?.url ?? m.imageUrl,
        mediaType: m.media[0]?.mediaType ?? m.mediaType,
        isReel: m.isReel,
        caption: m.caption,
        createdAt: m.createdAt,
      }];
    });

    // Best time to post: when your audience engages (last 90 days, IST, Mon=0).
    const viewSet = new Set<Ev>(viewEvents);
    const heat: number[][] = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    let basis = 0;
    for (const e of all) {
      if (e.at < heatSince) continue;
      const ist = new Date(e.at.getTime() + IST_MS);
      const wd = (ist.getUTCDay() + 6) % 7;
      const weight = viewSet.has(e) ? 1 : 2;
      heat[wd][ist.getUTCHours()] += weight;
      basis++;
    }
    const cells: { weekday: number; hour: number; score: number }[] = [];
    heat.forEach((row, wd) => row.forEach((v, h) => { if (v > 0) cells.push({ weekday: wd, hour: h, score: v }); }));
    cells.sort((a, b) => b.score - a.score);
    const hourTotals = Array.from({ length: 24 }, (_, h) => heat.reduce((s, row) => s + row[h], 0));
    const bestHour = basis ? hourTotals.indexOf(Math.max(...hourTotals)) : null;

    return {
      days: d,
      postsPublished: posts.filter((p) => p.createdAt >= since).length,
      reelsPublished: posts.filter((p) => p.createdAt >= since && p.isReel).length,
      totals: {
        ...cur,
        engagement: cur.likes + cur.comments + cur.saves,
        followers: followerTotal,
        newFollowers: follows.length,
      },
      previous: prev,
      daily: dailyRows,
      followerSeries,
      topPosts,
      bestTimes: { heat, top: cells.slice(0, 3), bestHour, basis },
      viewTrackingSince: firstView?.createdAt ?? null,
    };
  }
}
