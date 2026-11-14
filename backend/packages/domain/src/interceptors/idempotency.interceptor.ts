import {
  CallHandler,
  ExecutionContext,
  ConflictException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { from, Observable, of } from 'rxjs';
import { map, switchMap, finalize } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { IDEMPOTENT_KEY, type IdempotentOptions } from '@nairacloud/common';
import { injectRedis } from '../redis/redis.module';
import Redis from 'ioredis';

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @injectRedis() private readonly redis: Redis,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const options = this.reflector.getAllAndOverride<IdempotentOptions>(IDEMPOTENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const body = req.body ?? {};
    const key =
      (options.keyGenerator ? options.keyGenerator(req, body) : undefined) ??
      req.headers['idempotency-key'] ??
      body?.reference ??
      req.headers['x-idempotency-key'] ??
      undefined;

    if (!key) {
      return next.handle();
    }

    const redisKey = `idem:${String(key)}`;
    const lockKey = `${redisKey}:lock`;
    const ttlSeconds = options.ttlSeconds ?? 24 * 3600;

    // IMPORTANT: Do not make the switchMap callback async and return an
    // Observable from it. That creates Observable<Observable<T>>, causing
    // Nest's response interceptor to serialize an Observable instead of the
    // controller result (checkout fields then appear as undefined).
    return from(this.redis.get(redisKey)).pipe(
      switchMap((cached) => {
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            // Never replay a poisoned cache entry (e.g. a serialized Observable
            // that was stored as `{}`); treat it as a miss and rebuild it.
            const empty =
              parsed === null ||
              (typeof parsed === 'object' &&
                !Array.isArray(parsed) &&
                Object.keys(parsed).length === 0);
            if (empty) {
              return from(this.redis.del(redisKey)).pipe(
                switchMap(() => this.acquireAndRun(lockKey, redisKey, ttlSeconds, next)),
              );
            }
            return of(parsed);
          } catch {
            return from(this.redis.del(redisKey)).pipe(
              switchMap(() => this.acquireAndRun(lockKey, redisKey, ttlSeconds, next)),
            );
          }
        }
        return this.acquireAndRun(lockKey, redisKey, ttlSeconds, next);
      }),
    );
  }

  private acquireAndRun(
    lockKey: string,
    redisKey: string,
    ttlSeconds: number,
    next: CallHandler,
  ): Observable<any> {
    return from(this.redis.set(lockKey, '1', 'EX', 120, 'NX')).pipe(
      switchMap((acquired) => {
        // Redis is deliberately optional in local/degraded deployments.
        if (acquired === null) return next.handle();
        if (!acquired) {
          throw new ConflictException('A request with this idempotency key is already in progress');
        }
        return next.handle().pipe(
          switchMap((result) =>
            from(this.redis.set(redisKey, JSON.stringify(result), 'EX', ttlSeconds)).pipe(
              map(() => result),
            ),
          ),
          // Failed requests must remain retryable and must not be cached.
          finalize(() => {
            void this.redis.del(lockKey).catch(() => undefined);
          }),
        );
      }),
    );
  }
}
