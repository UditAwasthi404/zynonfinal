import { describe, expect, it } from 'vitest';
import { BloomFilter } from './bloom-filter';

describe('BloomFilter', () => {
  it('never false-negatives for inserted usernames', () => {
    const bloom = BloomFilter.create(1000, 0.01);
    const names = ['alice', 'bob', 'carol', 'dave_1', 'eve.z'];
    for (const n of names) bloom.add(n);
    for (const n of names) {
      expect(bloom.mightContain(n)).toBe(true);
      expect(bloom.mightContain(n.toUpperCase())).toBe(true);
    }
  });

  it('round-trips through a snapshot', () => {
    const bloom = BloomFilter.create(500, 0.01);
    const names = ['zynon', 'notes', 'alice', 'bob_2'];
    for (const n of names) bloom.add(n);
    for (const n of names) expect(bloom.mightContain(n)).toBe(true);

    const snap = bloom.snapshot();
    expect(Buffer.from(snap.bits, 'base64').length).toBe(Math.ceil(snap.m / 8));

    const restored = BloomFilter.fromSnapshot(snap);
    for (const n of names) expect(restored.mightContain(n)).toBe(true);
    expect(restored.m).toBe(bloom.m);
    expect(restored.k).toBe(bloom.k);
    expect(restored.snapshot().bits).toBe(snap.bits);
  });

  it('reports absent for never-seen names most of the time', () => {
    const bloom = BloomFilter.create(200, 0.01);
    for (let i = 0; i < 50; i++) bloom.add(`user_${i}`);
    let free = 0;
    for (let i = 0; i < 50; i++) {
      if (!bloom.mightContain(`fresh_${i}`)) free += 1;
    }
    expect(free).toBeGreaterThan(40);
  });
});
