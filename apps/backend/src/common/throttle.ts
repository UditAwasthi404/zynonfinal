import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

export type ThrottleOptions = { limit: number; ttl: number };

const THROTTLE_KEY = 'custom_throttle';
const SKIP_THROTTLE_KEY = 'skip_custom_throttle';

/** Per-route override: `@Throttle({ default: { limit: 5, ttl: 60_000 } })` */
export const Throttle = (opts: { default: ThrottleOptions }) =>
  SetMetadata(THROTTLE_KEY, opts.default);

export const SkipThrottle = () => SetMetadata(SKIP_THROTTLE_KEY, true);

/**
 * In-memory rate limiter (ESM-native).
 * Replaces `@nestjs/throttler`, which is still CommonJS and crashes Nest 12 on Vercel
 * with ERR_REQUIRE_ESM.
 */
@Injectable()
export class ThrottleGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_THROTTLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    const opts =
      this.reflector.getAllAndOverride<ThrottleOptions>(THROTTLE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? {
        limit: Number(process.env.THROTTLE_LIMIT ?? 200),
        ttl: Number(process.env.THROTTLE_TTL_MS ?? 60_000),
      };

    const req = context.switchToHttp().getRequest<Request>();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${ip}:${context.getClass().name}:${String(context.getHandler().name)}`;
    const now = Date.now();
    const windowStart = now - opts.ttl;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > windowStart);

    if (recent.length >= opts.limit) {
      throw new HttpException('Too Many Requests', HttpStatus.TOO_MANY_REQUESTS);
    }

    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}
