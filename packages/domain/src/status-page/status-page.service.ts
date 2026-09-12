import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_KEYS, STATUS_CACHE_TTL_SECONDS } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';
import { injectRedis } from '../redis/redis.module';

@Injectable()
export class StatusPageService {
  constructor(
    private readonly prisma: PrismaService,
    @injectRedis() private readonly redis: Redis,
  ) {}

  async publicStatus() {
    const cached = await this.redis.get(REDIS_KEYS.statusPage);
    if (cached) return JSON.parse(cached);
    const [nodes, incidents] = await Promise.all([
      this.prisma.node.findMany(),
      this.prisma.incident.findMany({
        where: { status: { not: 'resolved' } },
        orderBy: { startedAt: 'desc' },
      }),
    ]);
    const computeOk = nodes.some((n) => n.status === 'ONLINE');
    const payload = {
      overall: incidents.length === 0 && computeOk ? 'operational' : 'degraded',
      components: {
        'control-plane': 'operational',
        api: 'operational',
        payments: 'operational',
        compute: computeOk ? 'operational' : 'major_outage',
        networking: computeOk ? 'operational' : 'degraded',
        dashboard: 'operational',
      },
      openIncidents: incidents,
      generatedAt: new Date().toISOString(),
    };
    await this.redis.set(
      REDIS_KEYS.statusPage,
      JSON.stringify(payload),
      'EX',
      STATUS_CACHE_TTL_SECONDS,
    );
    return payload;
  }

  incidents() {
    return this.prisma.incident.findMany({ orderBy: { startedAt: 'desc' }, take: 50 });
  }

  async stats() {
    const cached = await this.redis.get(REDIS_KEYS.publicStats);
    if (cached) return JSON.parse(cached);
    const [activeInstances, customers, nodes] = await Promise.all([
      this.prisma.instance.count({ where: { status: 'RUNNING' } }),
      this.prisma.user.count({ where: { role: 'CUSTOMER', status: 'ACTIVE' } }),
      this.prisma.node.count({ where: { status: 'ONLINE' } }),
    ]);
    const payload = { activeInstances, customers, onlineNodes: nodes };
    await this.redis.set(REDIS_KEYS.publicStats, JSON.stringify(payload), 'EX', STATUS_CACHE_TTL_SECONDS);
    return payload;
  }

  createIncident(dto: { title: string; component: string; status: string; message?: string }) {
    return this.prisma.incident.create({ data: dto });
  }

  async patchIncident(id: string, dto: { status?: string; message?: string; title?: string }) {
    const data: Record<string, unknown> = { ...dto };
    if (dto.status === 'resolved') data.resolvedAt = new Date();
    return this.prisma.incident.update({ where: { id }, data });
  }
}
