import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { RequestContext } from '../types/request-context.js';

function firstForwardedIp(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  const raw = Array.isArray(value) ? value[0] : value;
  return raw.split(',')[0]?.trim() || undefined;
}

export const ReqContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestContext => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const forwarded = firstForwardedIp(request.headers['x-forwarded-for']);

    return {
      ipAddress: forwarded || request.ip || request.socket.remoteAddress,
      userAgent: request.headers['user-agent'],
    };
  },
);
