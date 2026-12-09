import { createHash } from 'crypto';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import Redis from 'ioredis';
import { AppError, hmacSha256Hex, timingSafeEqualStr } from '@nairacloud/common';
import { injectRedis } from '../redis/redis.module';

const FIVE_MINUTES_SECONDS = 300;

function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

@Injectable()
export class AgentHmacGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    @injectRedis() private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { rawBody?: Buffer }>();

    // ── Deplogram control-plane HMAC ──────────────────────────────────────
    const serviceId = req.headers['x-nairacloud-service-id'];
    if (typeof serviceId === 'string' && serviceId) {
      return this.validateDeplogramHmac(req);
    }

    // ── Node agent HMAC ───────────────────────────────────────────────────
    const ts = req.headers['x-timestamp'];
    const sig = req.headers['x-signature'];
    if (typeof ts !== 'string' || typeof sig !== 'string' || !ts || !sig) {
      throw new AppError('AGENT_AUTH', 'Missing agent authentication headers', 401);
    }

    const nowSeconds = Date.now() / 1000;
    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > FIVE_MINUTES_SECONDS) {
      throw new AppError('AGENT_AUTH', 'Stale agent timestamp', 401);
    }

    const secret = this.config.getOrThrow<string>('AGENT_HMAC_SECRET');
    const path = req.originalUrl.split('?')[0];
    const body = req.rawBody ? req.rawBody.toString('utf8') : '';
    const expected = hmacSha256Hex(secret, `${ts}${req.method.toUpperCase()}${path}${body}`);
    if (!timingSafeEqualStr(expected, sig)) {
      throw new AppError('AGENT_AUTH', 'Invalid agent signature', 401);
    }

    const replayKey = `agent:hmac:replay:${createHash('sha256').update(sig).digest('hex')}`;
    const ttlSeconds = Math.max(1, Math.ceil(tsNum + FIVE_MINUTES_SECONDS - nowSeconds));
    let stored: string | null;
    try {
      stored = await this.redis.set(replayKey, '1', 'EX', ttlSeconds, 'NX');
    } catch {
      throw new AppError('AGENT_AUTH', 'Agent replay protection is unavailable', 503);
    }
    if (stored !== 'OK') {
      if (this.redis.status !== 'ready') {
        throw new AppError('AGENT_AUTH', 'Agent replay protection is unavailable', 503);
      }
      throw new AppError('AGENT_AUTH', 'Replayed agent request', 401);
    }

    return true;
  }

  private async validateDeplogramHmac(req: Request & { rawBody?: Buffer }): Promise<boolean> {
    const serviceId = req.headers['x-nairacloud-service-id'];
    const timestamp = req.headers['x-nairacloud-timestamp'];
    const nonce = req.headers['x-nairacloud-nonce'];
    const signature = req.headers['x-nairacloud-signature'];

    if (
      typeof serviceId !== 'string' ||
      typeof timestamp !== 'string' ||
      typeof nonce !== 'string' ||
      typeof signature !== 'string' ||
      !serviceId ||
      !timestamp ||
      !nonce ||
      !signature
    ) {
      throw new AppError('DEPLOGRAM_AUTH', 'Missing deplogram authentication headers', 401);
    }

    const expectedServiceId = this.config.getOrThrow<string>('DEPLOGRAM_SERVICE_ID');
    if (serviceId !== expectedServiceId) {
      throw new AppError('DEPLOGRAM_AUTH', 'Invalid deplogram service identity', 401);
    }

    const nowSeconds = Date.now() / 1000;
    const tsNum = Number(timestamp);
    // Accept both seconds and milliseconds so a client that sends a 13-digit
    // timestamp is not rejected as stale. Normalize for the window and TTL.
    const tsSeconds = tsNum > 1e12 ? tsNum / 1000 : tsNum;
    if (!Number.isFinite(tsSeconds) || Math.abs(nowSeconds - tsSeconds) > FIVE_MINUTES_SECONDS) {
      throw new AppError('DEPLOGRAM_AUTH', 'Stale deplogram timestamp', 401);
    }

    const secret = this.config.getOrThrow<string>('DEPLOGRAM_SERVICE_SECRET');
    const path = req.originalUrl.split('?')[0];
    const body = req.rawBody ? req.rawBody.toString('utf8') : '';
    const bodyHash = sha256Hex(body);
    const canonical = [serviceId, timestamp, nonce, req.method.toUpperCase(), path, bodyHash].join('\n');
    const expected = hmacSha256Hex(secret, canonical);
    if (!timingSafeEqualStr(expected, signature)) {
      throw new AppError('DEPLOGRAM_AUTH', 'Invalid deplogram signature', 401);
    }

    const replayKey = `deplogram:hmac:replay:${createHash('sha256').update(signature).digest('hex')}`;
    const ttlSeconds = Math.max(1, Math.ceil(tsSeconds + FIVE_MINUTES_SECONDS - nowSeconds));
    let stored: string | null;
    try {
      stored = await this.redis.set(replayKey, '1', 'EX', ttlSeconds, 'NX');
    } catch {
      throw new AppError('DEPLOGRAM_AUTH', 'Deplogram replay protection is unavailable', 503);
    }
    if (stored !== 'OK') {
      if (this.redis.status !== 'ready') {
        throw new AppError('DEPLOGRAM_AUTH', 'Deplogram replay protection is unavailable', 503);
      }
      throw new AppError('DEPLOGRAM_AUTH', 'Replayed deplogram request', 401);
    }

    return true;
  }
}
