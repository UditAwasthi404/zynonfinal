import { Injectable } from '@nestjs/common';

type Entry = { value: unknown; expiresAt: number };

@Injectable()
export class MemoryCacheService {
  private readonly store = new Map<string, Entry>();

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async getOrSet<T>(
    key: string,
    ttlMs: number,
    factory: () => Promise<T>,
  ): Promise<T> {
    const hit = this.get<T>(key);
    if (hit !== undefined) return hit;
    const value = await factory();
    this.set(key, value, ttlMs);
    return value;
  }

  invalidate(prefixOrKey: string): void {
    if (this.store.has(prefixOrKey)) {
      this.store.delete(prefixOrKey);
    }
    for (const key of [...this.store.keys()]) {
      if (key.startsWith(prefixOrKey)) this.store.delete(key);
    }
  }
}
