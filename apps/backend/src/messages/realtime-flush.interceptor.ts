import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { catchError, concatMap, from, mergeMap, throwError } from 'rxjs';
import { MessagesRealtimeService } from './messages-realtime.service';

/**
 * Vercel Functions can be frozen as soon as the response is sent, which would
 * drop fire-and-forget Ably publishes. Await them (bounded) before replying.
 */
@Injectable()
export class RealtimeFlushInterceptor implements NestInterceptor {
  constructor(private readonly realtime: MessagesRealtimeService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== 'http' || !this.realtime.ablyEnabled) {
      return next.handle();
    }
    return next.handle().pipe(
      concatMap(async (value: unknown) => {
        await this.realtime.flush();
        return value;
      }),
      catchError((err: unknown) =>
        from(this.realtime.flush()).pipe(mergeMap(() => throwError(() => err))),
      ),
    );
  }
}
