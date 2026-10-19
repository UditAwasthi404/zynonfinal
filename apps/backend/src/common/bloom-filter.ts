/**
 * Keep in sync with packages/shared/src/bloom-filter.ts
 * (Nest CJS build avoids importing the ESM shared package directly.)
 */

export type BloomSnapshot = {
  m: number;
  k: number;
  n: number;
  bits: string;
  version: number;
};

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mix(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

export function bloomBitCount(n: number, p = 0.01): number {
  if (n <= 0) return 2048;
  const m = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
  return Math.max(2048, Math.ceil(m / 8) * 8);
}

export function bloomHashCount(m: number, n: number): number {
  if (n <= 0) return 7;
  return Math.max(1, Math.round((m / n) * Math.LN2));
}

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export class BloomFilter {
  readonly m: number;
  readonly k: number;
  n: number;
  version: number;
  private readonly bits: Uint8Array;

  constructor(opts: {
    m: number;
    k: number;
    n?: number;
    version?: number;
    bits?: Uint8Array;
  }) {
    this.m = opts.m;
    this.k = opts.k;
    this.n = opts.n ?? 0;
    this.version = opts.version ?? 1;
    const byteLen = Math.ceil(this.m / 8);
    this.bits = opts.bits ? new Uint8Array(opts.bits) : new Uint8Array(byteLen);
    if (this.bits.length !== byteLen) {
      throw new Error('Bloom bit array length mismatch');
    }
  }

  static create(expectedItems: number, falsePositiveRate = 0.01): BloomFilter {
    const m = bloomBitCount(expectedItems, falsePositiveRate);
    const k = bloomHashCount(m, Math.max(1, expectedItems));
    return new BloomFilter({ m, k });
  }

  static fromSnapshot(snap: BloomSnapshot): BloomFilter {
    return new BloomFilter({
      m: snap.m,
      k: snap.k,
      n: snap.n,
      version: snap.version,
      bits: base64ToBytes(snap.bits),
    });
  }

  private indexes(value: string): number[] {
    const key = value.toLowerCase().trim();
    const h1 = fnv1a(key);
    // Keep unsigned — `| 1` alone can yield a negative int32 and corrupt indexes.
    const h2 = (mix(key, 0x9e3779b9) | 1) >>> 0;
    const out: number[] = [];
    for (let i = 0; i < this.k; i++) {
      out.push((h1 + i * h2) % this.m);
    }
    return out;
  }

  add(value: string): void {
    for (const i of this.indexes(value)) {
      this.bits[i >> 3]! |= 1 << (i & 7);
    }
    this.n += 1;
  }

  mightContain(value: string): boolean {
    for (const i of this.indexes(value)) {
      if ((this.bits[i >> 3]! & (1 << (i & 7))) === 0) return false;
    }
    return true;
  }

  snapshot(): BloomSnapshot {
    return {
      m: this.m,
      k: this.k,
      n: this.n,
      bits: bytesToBase64(this.bits),
      version: this.version,
    };
  }
}
