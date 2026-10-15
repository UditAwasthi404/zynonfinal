import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

/**
 * Logs per-request wall time. Pair with Prisma `$on('query')` in non-prod
 * for DB timing. Tradeoff: logger volume in prod — keep at debug/info.
 */
@Injectable()
export class TimingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      url?: string;
    }>();
    const started = Date.now();
    const label = `${req.method ?? '?'} ${req.url ?? '?'}`;

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(`${label} ${Date.now() - started}ms`);
        },
        error: () => {
          this.logger.warn(`${label} ${Date.now() - started}ms (error)`);
        },
      }),
    );
  }
}
