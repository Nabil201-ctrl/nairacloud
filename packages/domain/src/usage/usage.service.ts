import { Injectable } from '@nestjs/common';
import { PrismaService } from '@nairacloud/prisma';

@Injectable()
export class UsageService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(userId: string) {
    const instances = await this.prisma.instance.findMany({
      where: { userId, deletedAt: null, status: { not: 'DELETED' } },
      include: { plan: true },
    });
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const rollup = await this.prisma.usageMetric.groupBy({
      by: ['instanceId'],
      where: { instanceId: { in: instances.map((i) => i.id) }, timestamp: { gte: since } },
      _avg: { cpuPct: true, ramMb: true, diskGb: true, networkMb: true },
    });
    return {
      instanceCount: instances.length,
      last24h: rollup,
      instances: instances.map((i) => ({
        id: i.id,
        hostname: i.hostname,
        plan: i.plan.name,
        status: i.status,
      })),
    };
  }

  async history(userId: string, months: number) {
    const since = new Date();
    since.setMonth(since.getMonth() - months);
    const instances = await this.prisma.instance.findMany({
      where: { userId },
      select: { id: true },
    });
    return this.prisma.usageRollup.findMany({
      where: {
        instanceId: { in: instances.map((i) => i.id) },
        period: 'daily',
        periodStart: { gte: since },
      },
      orderBy: { periodStart: 'asc' },
    });
  }

  async ingest(
    instanceId: string,
    sample: { cpuPct: number; ramMb: number; diskGb: number; networkMb: number },
  ) {
    await this.prisma.usageMetric.create({
      data: { instanceId, ...sample },
    });
  }

  async rollupHourly(): Promise<number> {
    const since = new Date(Date.now() - 2 * 3600 * 1000);
    const rows = await this.prisma.usageMetric.findMany({
      where: { timestamp: { gte: since } },
    });
    const buckets = new Map<string, typeof rows>();
    for (const r of rows) {
      const hour = new Date(r.timestamp);
      hour.setMinutes(0, 0, 0);
      const key = `${r.instanceId}|${hour.toISOString()}`;
      const arr = buckets.get(key) ?? [];
      arr.push(r);
      buckets.set(key, arr);
    }
    let written = 0;
    for (const [key, samples] of buckets) {
      const [instanceId, iso] = key.split('|');
      const periodStart = new Date(iso);
      const avg = (sel: (s: (typeof samples)[0]) => number) =>
        samples.reduce((a, s) => a + sel(s), 0) / samples.length;
      await this.prisma.usageRollup.upsert({
        where: {
          instanceId_period_periodStart: { instanceId, period: 'hourly', periodStart },
        },
        update: {
          avgCpuPct: avg((s) => s.cpuPct),
          avgRamMb: avg((s) => s.ramMb),
          avgDiskGb: avg((s) => s.diskGb),
          avgNetworkMb: avg((s) => s.networkMb),
          samples: samples.length,
        },
        create: {
          instanceId,
          period: 'hourly',
          periodStart,
          avgCpuPct: avg((s) => s.cpuPct),
          avgRamMb: avg((s) => s.ramMb),
          avgDiskGb: avg((s) => s.diskGb),
          avgNetworkMb: avg((s) => s.networkMb),
          samples: samples.length,
        },
      });
      written++;
    }
    return written;
  }
}
