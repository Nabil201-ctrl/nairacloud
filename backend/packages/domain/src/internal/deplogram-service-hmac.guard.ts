import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { AppError } from '@nairacloud/common';
import { injectRedis } from '../redis/redis.module';
import type { Redis } from 'ioredis';

@Injectable()
export class DeplogramServiceHmacGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService,
    @injectRedis() private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { rawBody?: Buffer }>();
    const serviceId = String(req.headers['x-nairacloud-service-id'] ?? '');
    const timestamp = String(req.headers['x-nairacloud-timestamp'] ?? '');
    const nonce = String(req.headers['x-nairacloud-nonce'] ?? '');
    const signature = String(req.headers['x-nairacloud-signature'] ?? '');
    const expectedServiceId = this.config.get<string>('DEPLOGRAM_SERVICE_ID', '');
    const secret = this.config.get<string>('DEPLOGRAM_SERVICE_SECRET', '');
    if (!expectedServiceId || !secret || serviceId !== expectedServiceId) {
      throw new AppError('SERVICE_AUTH', 'Unrecognized platform service identity', 401);
    }
    const timestampMs = Number(timestamp);
    if (!/^\\d{13}$/.test(timestamp) || !Number.isSafeInteger(timestampMs) || Math.abs(Date.now() - timestampMs) > 60_000) {
      throw new AppError('SERVICE_AUTH', 'Expired platform service signature', 401);
    }
    if (!/^[a-f0-9]{48}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(signature)) {
      throw new AppError('SERVICE_AUTH', 'Malformed platform service signature', 401);
    }
    const body = req.rawBody ? req.rawBody.toString('utf8') : '';
    const bodyHash = createHash('sha256').update(body).digest('hex');
    const canonical = [serviceId, timestamp, nonce, req.method.toUpperCase(), req.originalUrl, bodyHash].join('\n');
    const expected = createHmac('sha256', secret).update(canonical).digest();
    const supplied = Buffer.from(signature, 'hex');
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      throw new AppError('SERVICE_AUTH', 'Invalid platform service signature', 401);
    }
    const replayKey = `nairacloud:service-nonce:${serviceId}:${nonce}`;
    const accepted = await this.redis.set(replayKey, '1', 'EX', 120, 'NX');
    if (accepted !== 'OK') {
      throw new AppError('SERVICE_AUTH', 'Platform service signature has already been used', 401);
    }
    return true;
  }
}
