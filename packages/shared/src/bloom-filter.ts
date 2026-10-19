/**
 * Portable Bloom filter (Kirsch–Mitzenmacher double hashing).
 * Same snapshot works in Node and the browser for signup username checks.
 */

export type BloomSnapshot = {
  /** Bit array length */
  m: number;
  /** Independent hash count */
  k: number;
  /** Items inserted (approx.) */
  n: number;
  /** Bit array as base64 */
  bits: string;
  /** Bumped when the filter is fully rebuilt */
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

/** Optimal bit count for n items at false-positive rate p. */
export function bloomBitCount(n: number, p = 0.01): number {
  if (n <= 0) return 2048;
  const m = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
  // Round up to a multiple of 8 for clean byte packing.
  return Math.max(2048, Math.ceil(m / 8) * 8);
}

export function bloomHashCount(m: number, n: number): number {
  if (n <= 0) return 7;
  return Math.max(1, Math.round((m / n) * Math.LN2));
}

/** Pure base64 — no Node `Buffer` or DOM `btoa`/`atob` (shared package is lib: ES2022 only). */
const B64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += B64[(triple >> 18) & 63];
    out += B64[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? B64[triple & 63] : "=";
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]!);
    const b = B64.indexOf(clean[i + 1]!);
    const c = i + 2 < clean.length ? B64.indexOf(clean[i + 2]!) : 0;
    const d = i + 3 < clean.length ? B64.indexOf(clean[i + 3]!) : 0;
    const triple = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (triple >> 16) & 255;
    if (o < out.length) out[o++] = (triple >> 8) & 255;
    if (o < out.length) out[o++] = triple & 255;
  }
  return out;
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
      throw new Error("Bloom bit array length mismatch");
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

  /** True → maybe present (check DB). False → definitely absent. */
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
