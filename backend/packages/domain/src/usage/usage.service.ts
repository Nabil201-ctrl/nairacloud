import { Injectable } from '@nestjs/common';
import { InstanceModel, PlanModel, UsageMetricModel, UsageRollupModel } from '@nairacloud/mongoose';

@Injectable()
export class UsageService {
  async summary(userId: string) {
    const instances = await InstanceModel.find({
      userId,
      deletedAt: null,
      status: { $ne: 'DELETED' },
    });
    const planIds = [...new Set(instances.map((i) => i.planId))];
    const plans = await PlanModel.find({ _id: { $in: planIds } });
    const planById = new Map<string, string>(plans.map((p) => [p.id, p.name]));
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const avgRows = await UsageMetricModel.aggregate([
      { $match: { instanceId: { $in: instances.map((i) => i.id) }, timestamp: { $gte: since } } },
      {
        $group: {
          _id: '$instanceId',
          cpuPct: { $avg: '$cpuPct' },
          ramMb: { $avg: '$ramMb' },
          diskGb: { $avg: '$diskGb' },
          networkMb: { $avg: '$networkMb' },
        },
      },
    ]);
    const rollup = avgRows.map((r) => ({
      instanceId: r._id,
      _avg: { cpuPct: r.cpuPct, ramMb: r.ramMb, diskGb: r.diskGb, networkMb: r.networkMb },
    }));
    return {
      instanceCount: instances.length,
      last24h: rollup,
      instances: instances.map((i) => ({
        id: i.id,
        hostname: i.hostname,
        plan: planById.get(i.planId),
        status: i.status,
      })),
    };
  }

  async history(userId: string, months: number) {
    const since = new Date();
    since.setMonth(since.getMonth() - months);
    const instances = await InstanceModel.find({ userId }).select({ id: 1 });
    return UsageRollupModel.find({
      instanceId: { $in: instances.map((i) => i.id) },
      period: 'daily',
      periodStart: { $gte: since },
    }).sort({ periodStart: 1 });
  }

  async ingest(
    instanceId: string,
    sample: { cpuPct: number; ramMb: number; diskGb: number; networkMb: number },
  ) {
    await UsageMetricModel.create({ instanceId, ...sample });
  }

  async rollupHourly(): Promise<number> {
    const since = new Date(Date.now() - 2 * 3600 * 1000);
    const rows = await UsageMetricModel.find({ timestamp: { $gte: since } });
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
      const update = {
        avgCpuPct: avg((s) => s.cpuPct),
        avgRamMb: avg((s) => s.ramMb),
        avgDiskGb: avg((s) => s.diskGb),
        avgNetworkMb: avg((s) => s.networkMb),
        samples: samples.length,
      };
      await UsageRollupModel.findOneAndUpdate(
        { instanceId, period: 'hourly', periodStart },
        { $set: update, $setOnInsert: { instanceId, period: 'hourly', periodStart } },
        { upsert: true },
      );
      written++;
    }
    return written;
  }
}
