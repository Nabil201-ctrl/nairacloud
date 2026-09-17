import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';
import Redis from 'ioredis';
import { injectRedis } from '../redis/redis.module';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @injectRedis() private readonly redis: Redis,
  ) {}

  @Public()
  @Get('health')
  live() {
    return { status: 'ok', service: 'nairacloud-api' };
  }

  @Public()
  @Get('ready')
  async ready() {
    try {
      await this.prisma.$runCommandRaw({ ping: 1 });
      const pong = await this.redis.ping();
      if (pong !== 'PONG') throw new Error('redis down');
      return { status: 'ok', mongodb: 'up', redis: 'up' };
    } catch {
      throw new ServiceUnavailableException({
        success: false,
        error: { code: 'NOT_READY', message: 'Dependency check failed' },
      });
    }
  }
}
