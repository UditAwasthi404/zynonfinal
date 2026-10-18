import { describe, expect, it } from 'vitest';
import { rankFeedPosts } from './feed-ranker';

describe('rankFeedPosts', () => {
  const base = {
    favoriteIds: new Set<string>(['fav']),
    mutedAuthorIds: new Set<string>(),
    excludedPostIds: new Set<string>(),
    now: new Date('2026-10-18T12:00:00Z'),
  };

  const posts = [
    {
      id: '1',
      userId: 'a',
      createdAt: new Date('2026-10-18T10:00:00Z'),
      likesCount: 1,
    },
    {
      id: '2',
      userId: 'fav',
      createdAt: new Date('2026-10-18T09:00:00Z'),
      likesCount: 0,
    },
  ];

  it('boosts favorites in FOLLOWING mode', () => {
    const ranked = rankFeedPosts(posts, { ...base, mode: 'FOLLOWING' });
    expect(ranked[0]!.userId).toBe('fav');
    expect(ranked[0]!.rankReason).toContain('Favorites');
  });

  it('filters to favorites only in FAVORITES mode', () => {
    const ranked = rankFeedPosts(posts, { ...base, mode: 'FAVORITES' });
    expect(ranked).toHaveLength(1);
    expect(ranked[0]!.userId).toBe('fav');
  });

  it('excludes muted authors', () => {
    const ranked = rankFeedPosts(posts, {
      ...base,
      mode: 'FOLLOWING',
      mutedAuthorIds: new Set(['fav']),
    });
    expect(ranked.every((p) => p.userId !== 'fav')).toBe(true);
  });
});
