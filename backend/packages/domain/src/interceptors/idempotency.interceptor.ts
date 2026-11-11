import {
  CallHandler,
  ExecutionContext,
  ConflictException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { from, Observable, of } from 'rxjs';
import { switchMap, finalize } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { IDEMPOTENT_KEY, type IdempotentOptions } from '@nairacloud/common';
import { injectRedis } from '../redis/redis.module';
import { Inject } from '@nestjs/common';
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

    return from(this.redis.get(redisKey)).pipe(
      switchMap(async (cached) => {
        if (cached) {
          try {
            return of(JSON.parse(cached));
          } catch {
            await this.redis.del(redisKey);
          }
        }
        const acquired = await this.redis.set(lockKey, '1', 'EX', 120, 'NX');
        // Redis is deliberately optional in local/degraded deployments.
        if (acquired === null) return next.handle();
        if (!acquired) {
          throw new ConflictException('A request with this idempotency key is already in progress');
        }
        return next.handle().pipe(
          switchMap((result) =>
            from(this.redis.set(redisKey, JSON.stringify(result), 'EX', ttlSeconds)).pipe(
              switchMap(() => from(this.redis.del(lockKey))),
              switchMap(() => of(result)),
            ),
          ),
          // Failed requests must remain retryable and must not be cached.
          finalize(() => this.redis.del(lockKey).catch(() => undefined)),
        );
      }),
    );
  }
}
