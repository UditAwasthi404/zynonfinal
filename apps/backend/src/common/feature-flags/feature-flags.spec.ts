import { afterEach, describe, expect, it } from 'vitest';
import { getAllFeatureFlags, isFeatureEnabled } from './feature-flags';

describe('feature-flags', () => {
  afterEach(() => {
    delete process.env.FEATURE_CAROUSEL;
    delete process.env.FEATURE_FLAGS;
  });

  it('defaults public_roadmap and carousel on; reels off', () => {
    expect(isFeatureEnabled('public_roadmap')).toBe(true);
    expect(isFeatureEnabled('carousel')).toBe(true);
    expect(isFeatureEnabled('reels')).toBe(false);
  });

  it('honors FEATURE_<FLAG> env override', () => {
    process.env.FEATURE_CAROUSEL = 'true';
    expect(isFeatureEnabled('carousel')).toBe(true);
  });

  it('honors FEATURE_FLAGS JSON', () => {
    process.env.FEATURE_FLAGS = JSON.stringify({ reels: true });
    expect(isFeatureEnabled('reels')).toBe(true);
    expect(getAllFeatureFlags().reels).toBe(true);
  });
});
