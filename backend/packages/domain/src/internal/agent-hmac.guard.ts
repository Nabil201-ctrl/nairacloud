import { createHash } from 'crypto';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import Redis from 'ioredis';
import { AppError, hmacSha256Hex, timingSafeEqualStr } from '@nairacloud/common';
import { injectRedis } from '../redis/redis.module';

@Injectable()
export class AgentHmacGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    @injectRedis() private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { rawBody?: Buffer }>();
    const ts = req.headers['x-timestamp'];
    const sig = req.headers['x-signature'];
    if (typeof ts !== 'string' || typeof sig !== 'string' || !ts || !sig) {
      throw new AppError('AGENT_AUTH', 'Missing agent authentication headers', 401);
    }

    const nowSeconds = Date.now() / 1000;
    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > 300) {
      throw new AppError('AGENT_AUTH', 'Stale agent timestamp', 401);
    }

    const secret = this.config.getOrThrow<string>('AGENT_HMAC_SECRET');
    const path = req.originalUrl.split('?')[0];
    const body = req.rawBody ? req.rawBody.toString('utf8') : '';
    const expected = hmacSha256Hex(secret, `${ts}${req.method.toUpperCase()}${path}${body}`);
    if (!timingSafeEqualStr(expected, sig)) {
      throw new AppError('AGENT_AUTH', 'Invalid agent signature', 401);
    }

    // A valid timestamp/signature alone is replayable for up to five minutes.
    // Store a digest of each verified signature atomically so multiple API
    // replicas share the same replay window. Keep the key until this signature's
    // timestamp is no longer accepted (including the allowed future skew).
    const replayKey = `agent:hmac:replay:${createHash('sha256').update(sig).digest('hex')}`;
    const ttlSeconds = Math.max(1, Math.ceil(tsNum + 300 - nowSeconds));
    let stored: string | null;
    try {
      stored = await this.redis.set(replayKey, '1', 'EX', ttlSeconds, 'NX');
    } catch {
      // Authentication must fail closed if the shared replay store is down.
      throw new AppError('AGENT_AUTH', 'Agent replay protection is unavailable', 503);
    }
    if (stored !== 'OK') {
      // The Redis module's degraded no-op client also returns null. Do not
      // misreport an unavailable replay store as a replay, and never accept
      // requests when replay protection cannot be guaranteed.
      if (this.redis.status !== 'ready') {
        throw new AppError('AGENT_AUTH', 'Agent replay protection is unavailable', 503);
      }
      throw new AppError('AGENT_AUTH', 'Replayed agent request', 401);
    }

    return true;
  }
}
