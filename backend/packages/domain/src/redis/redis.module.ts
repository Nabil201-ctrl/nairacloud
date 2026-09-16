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
  const tlsEnabled =
    config.get<boolean>('REDIS_TLS') === true ||
    Boolean(url?.startsWith('rediss://'));
  const common = {
    maxRetriesPerRequest: null as null,
    enableReadyCheck: true,
    ...(tlsEnabled ? { tls: {} } : {}),
  };

  if (url) {
    return new Redis(url, common);
  }
  return new Redis({
    host: config.get('REDIS_HOST', 'localhost'),
    port: Number(config.get('REDIS_PORT', 6379)),
    password: config.get('REDIS_PASSWORD') || undefined,
    ...common,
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
