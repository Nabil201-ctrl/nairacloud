import { createHmac } from 'crypto';
import { ExecutionContext } from '@nestjs/common';
import Redis from 'ioredis';
import { ConfigService } from '@nestjs/config';
import { AgentHmacGuard } from './agent-hmac.guard';

describe('AgentHmacGuard', () => {
  const secret = 'test-agent-hmac-secret-with-sufficient-entropy';
  const path = '/internal/nodes/node-1/heartbeat';
  const body = '{"cpuPct":12}';

  function setup(redisResult: string | null = 'OK') {
    const now = Math.floor(Date.now() / 1000);
    const ts = String(now);
    const sig = createHmac('sha256', secret).update(`${ts}POST${path}${body}`).digest('hex');
    const redis = {
      status: 'ready',
      set: jest.fn().mockResolvedValue(redisResult),
    } as unknown as Redis;
    const config = {
      getOrThrow: jest.fn().mockReturnValue(secret),
    } as unknown as ConfigService;
    const request = {
      headers: { 'x-timestamp': ts, 'x-signature': sig },
      originalUrl: `${path}?ignored=query`,
      method: 'POST',
      rawBody: Buffer.from(body),
    };
    const context = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    return { guard: new AgentHmacGuard(config, redis), redis, context, sig };
  }

  it('accepts a valid signature once and stores its replay key atomically', async () => {
    const { guard, redis, context } = setup();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(redis.set).toHaveBeenCalledWith(
      expect.stringMatching(/^agent:hmac:replay:[a-f0-9]{64}$/),
      '1',
      'EX',
      expect.any(Number),
      'NX',
    );
  });

  it('rejects a signature that has already been used', async () => {
    const { guard, context } = setup(null);

    await expect(guard.canActivate(context)).rejects.toThrow('Replayed agent request');
  });

  it('rejects invalid signatures without consulting Redis', async () => {
    const { guard, context, redis } = setup();
    const request = context.switchToHttp().getRequest() as any;
    request.headers['x-signature'] = '0'.repeat(64);

    await expect(guard.canActivate(context)).rejects.toThrow('Invalid agent signature');
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('fails closed when Redis is unavailable', async () => {
    const { guard, context, redis } = setup();
    (redis.set as unknown as jest.Mock).mockRejectedValue(new Error('Redis unavailable'));

    await expect(guard.canActivate(context)).rejects.toThrow('Agent replay protection is unavailable');
  });

  it('fails closed when the degraded Redis client cannot store replay keys', async () => {
    const { guard, context, redis } = setup(null);
    (redis as any).status = 'end';

    await expect(guard.canActivate(context)).rejects.toThrow('Agent replay protection is unavailable');
  });
});
