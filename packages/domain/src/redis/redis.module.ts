import { Global, Inject, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export const REDIS = Symbol('REDIS');
export const REDIS_SUB = Symbol('REDIS_SUB');

export function injectRedis() {
  return Inject(REDIS);
}

function createRedis(config: ConfigService): Redis {
  const url = config.get<string>('REDIS_URL');
  if (url) {
    return new Redis(url, { maxRetriesPerRequest: null, enableReadyCheck: true });
  }
  return new Redis({
    host: config.get('REDIS_HOST', 'localhost'),
    port: Number(config.get('REDIS_PORT', 6379)),
    password: config.get('REDIS_PASSWORD') || undefined,
    maxRetriesPerRequest: null,
  });
}

@Global()
@Module({
  providers: [
    { provide: REDIS, useFactory: createRedis, inject: [ConfigService] },
    { provide: REDIS_SUB, useFactory: createRedis, inject: [ConfigService] },
  ],
  exports: [REDIS, REDIS_SUB],
})
export class RedisModule {}
