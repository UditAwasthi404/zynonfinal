import { describe, expect, it } from 'vitest';
import { extractHashtagNames } from './hashtags';

describe('extractHashtagNames', () => {
  it('parses unique tags case-insensitively', () => {
    expect(extractHashtagNames('Hello #Zynon and #feed #zynon!')).toEqual([
      'zynon',
      'feed',
    ]);
  });

  it('ignores empty / null', () => {
    expect(extractHashtagNames(null)).toEqual([]);
    expect(extractHashtagNames('')).toEqual([]);
  });
});
