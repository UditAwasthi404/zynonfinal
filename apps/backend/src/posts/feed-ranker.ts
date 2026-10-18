/**
 * Pluggable feed ranking (Z4). Heuristic v1 — swap for ML later.
 */

export type RankablePost = {
  id: string;
  userId: string;
  createdAt: Date;
  likesCount?: number;
  commentsCount?: number;
  fromFavorite?: boolean;
  authorId?: string;
};

export type RankContext = {
  mode: 'FOLLOWING' | 'FAVORITES' | 'LATEST' | 'SUGGESTED';
  favoriteIds: Set<string>;
  /** Authors muted via SEE_FEWER */
  mutedAuthorIds: Set<string>;
  /** Post ids marked not interested */
  excludedPostIds: Set<string>;
  now?: Date;
};

export type RankResult<T extends RankablePost> = T & {
  fromFavorite: boolean;
  rankReason: string;
  rankScore: number;
};

function hoursAgo(date: Date, now: Date): number {
  return Math.max(0, (now.getTime() - date.getTime()) / 3_600_000);
}

export function rankFeedPosts<T extends RankablePost>(
  posts: T[],
  ctx: RankContext,
): RankResult<T>[] {
  const now = ctx.now ?? new Date();

  const filtered = posts.filter((p) => {
    const authorId = p.authorId ?? p.userId;
    if (ctx.mutedAuthorIds.has(authorId)) return false;
    if (ctx.excludedPostIds.has(p.id)) return false;
    if (ctx.mode === 'FAVORITES' && !ctx.favoriteIds.has(authorId)) return false;
    return true;
  });

  const scored = filtered.map((p) => {
    const authorId = p.authorId ?? p.userId;
    const fromFavorite = ctx.favoriteIds.has(authorId);
    const ageH = hoursAgo(p.createdAt, now);
    const recency = Math.exp(-ageH / 36);
    const engagement =
      Math.log1p(p.likesCount ?? 0) * 0.35 +
      Math.log1p(p.commentsCount ?? 0) * 0.45;
    let score = recency * 2 + engagement;
    let reason = 'Recent from someone you follow';

    if (fromFavorite) {
      score += 3;
      reason = 'Prioritized from Favorites';
    }

    if (ctx.mode === 'LATEST') {
      score = -ageH;
      reason = 'Latest';
    } else if (ctx.mode === 'SUGGESTED') {
      score = engagement * 2 + recency;
      reason = fromFavorite
        ? 'Suggested · also in Favorites'
        : 'Suggested by engagement';
    } else if (ctx.mode === 'FOLLOWING' && !fromFavorite) {
      reason = 'From following';
    }

    return {
      ...p,
      fromFavorite,
      rankReason: reason,
      rankScore: score,
    };
  });

  if (ctx.mode === 'LATEST') {
    scored.sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    );
  } else {
    scored.sort(
      (a, b) =>
        b.rankScore - a.rankScore ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  return scored;
}
