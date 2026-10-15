import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';

type Entry = { status: number; body: unknown; expiresAt: number };

/**
 * In-memory idempotency for mutating requests with X-Idempotency-Key.
 * Tradeoff vs Redis: not shared across instances / lost on restart.
 * Good enough for single-node + client offline queue; swap to Redis later.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly store = new Map<string, Entry>();
  private readonly ttlMs = 24 * 60 * 60 * 1000;

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      headers?: Record<string, string | string[] | undefined>;
      user?: { userId?: string; sub?: string };
    }>();
    const method = (req.method ?? 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next.handle();
    }

    const raw = req.headers?.['x-idempotency-key'];
    const key = Array.isArray(raw) ? raw[0] : raw;
    if (!key || typeof key !== 'string' || key.length < 8) {
      return next.handle();
    }

    const user = req.user as { id?: string; sub?: string } | undefined;
    const userId = user?.id ?? user?.sub ?? 'anon';
    const cacheKey = `${userId}:${method}:${key}`;
    this.gc();

    const hit = this.store.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      const res = context.switchToHttp().getResponse<{
        status: (code: number) => void;
      }>();
      res.status(hit.status);
      return of(hit.body);
    }

    return next.handle().pipe(
      tap({
        next: (body) => {
          const res = context.switchToHttp().getResponse<{
            statusCode?: number;
          }>();
          this.store.set(cacheKey, {
            status: res.statusCode ?? 200,
            body,
            expiresAt: Date.now() + this.ttlMs,
          });
        },
      }),
    );
  }

  private gc() {
    if (this.store.size < 500) return;
    const now = Date.now();
    for (const [k, v] of this.store) {
      if (v.expiresAt <= now) this.store.delete(k);
    }
  }
}
