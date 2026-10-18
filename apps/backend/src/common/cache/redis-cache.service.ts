import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { MemoryCacheService } from './memory-cache.service';

type RedisLike = {
  get: (k: string) => Promise<string | null>;
  set: (
    k: string,
    v: string,
    mode?: string,
    ttl?: number,
  ) => Promise<unknown>;
  del: (...keys: string[]) => Promise<unknown>;
  keys: (pattern: string) => Promise<string[]>;
  quit: () => Promise<unknown>;
  connect?: () => Promise<void>;
};

/**
 * Z10: Redis-backed cache when REDIS_URL is set; otherwise delegates to memory.
 * ioredis is optional — install when you enable Redis.
 */
@Injectable()
export class RedisCacheService implements OnModuleDestroy {
  private readonly log = new Logger(RedisCacheService.name);
  private client: RedisLike | null = null;
  private ready = false;

  constructor(private readonly memory: MemoryCacheService) {
    void this.connect();
  }

  private async connect() {
    const url = process.env.REDIS_URL?.trim();
    if (!url) {
      this.log.log('REDIS_URL unset — using in-memory cache');
      return;
    }
    try {
      // Avoid static import so the package stays optional
      const req = eval('require') as (id: string) => {
        default?: new (url: string, opts?: object) => RedisLike;
      };
      const mod = req('ioredis');
      const Redis =
        mod.default ??
        (mod as unknown as new (url: string, opts?: object) => RedisLike);
      this.client = new Redis(url, {
        maxRetriesPerRequest: 1,
        enableReadyCheck: true,
        lazyConnect: true,
      });
      await this.client.connect?.();
      this.ready = true;
      this.log.log('Redis cache connected');
    } catch (err) {
      this.log.warn(
        `Redis unavailable (${err instanceof Error ? err.message : 'error'}); using memory cache`,
      );
      this.client = null;
      this.ready = false;
    }
  }

  async onModuleDestroy() {
    if (this.client) await this.client.quit().catch(() => undefined);
  }

  async getOrSet<T>(
    key: string,
    ttlMs: number,
    factory: () => Promise<T>,
  ): Promise<T> {
    if (!this.ready || !this.client) {
      return this.memory.getOrSet(key, ttlMs, factory);
    }
    try {
      const hit = await this.client.get(key);
      if (hit != null) return JSON.parse(hit) as T;
      const value = await factory();
      await this.client.set(key, JSON.stringify(value), 'PX', ttlMs);
      return value;
    } catch {
      return this.memory.getOrSet(key, ttlMs, factory);
    }
  }

  invalidate(prefix: string) {
    if (!this.ready || !this.client) {
      this.memory.invalidate(prefix);
      return;
    }
    void this.client
      .keys(`${prefix}*`)
      .then((keys) => (keys.length ? this.client!.del(...keys) : undefined))
      .catch(() => this.memory.invalidate(prefix));
  }
}
