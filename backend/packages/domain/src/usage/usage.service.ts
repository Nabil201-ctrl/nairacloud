import { Injectable, Logger } from '@nestjs/common';
import { InstanceModel, InstanceStatus, NodeModel, PlanModel, UsageMetricModel, UsageRollupModel } from '@nairacloud/mongoose';
import { NotificationsService } from '../notifications/notifications.service';
import { injectRedis } from '../redis/redis.module';
import { Redis } from 'ioredis';

@Injectable()
export class UsageService {
  private readonly logger = new Logger(UsageService.name);

  private static readonly USAGE_THRESHOLD_PCT = 85; // % of plan quota
  private static readonly METRICS_WINDOW_MS = 5 * 60 * 1000; // rolling window avg of recent samples
  private static readonly ALERT_COOLDOWN_MS = 60 * 60 * 1000; // one alert per instance per hour

  constructor(
    private readonly notifications: NotificationsService,
    @injectRedis() private readonly redis: Redis,
  ) {}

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
    void this.checkUsageThresholds();
  }

  /**
   * Per-instance usage check against the plan quota. Runs after every metric
   * push (metrics come in every ~15s from the agent) so a user near their own
   * instance limit is warned promptly. Only concerns the user's own instance —
   * never node- or cluster-level capacity. One alert per instance per hour.
   */
  async checkUsageThresholds(): Promise<void> {
    const now = Date.now();
    const since = new Date(now - UsageService.METRICS_WINDOW_MS);

    const instances = await InstanceModel.find({
      status: { $in: [InstanceStatus.RUNNING, InstanceStatus.BOOTING] },
      deletedAt: null,
      planId: { $ne: null, $exists: true },
    }).select('_id planId hostname userId').lean();

    for (const inst of instances) {
      try {
        const plan = (await PlanModel.findById(inst.planId)
          .select('cpu ramMb storageGb')
          .lean()) as unknown as { cpu?: number; ramMb?: number; storageGb?: number } | null;
        if (!plan) continue;

        if (!plan.cpu || !plan.ramMb || !plan.storageGb) continue;

        const m = await UsageMetricModel.aggregate([
          { $match: { instanceId: inst.id, timestamp: { $gte: since } } },
          { $sort: { timestamp: 1 } },
          { $limit: 3 },
          { $group: {
            _id: null,
            cpuPct: { $avg: '$cpuPct' },
            ramMb: { $avg: '$ramMb' },
            diskGb: { $avg: '$diskGb' },
          } },
        ]).limit(1);

        const agg = m[0];
        if (!agg) continue;

        // cpuPct is Docker's per-socket average; divide by plan CPU so the
        // percentage is relative to the instance's allocated vCPUs.
        const cpuPct = plan.cpu && agg.cpuPct ? Math.min(100, agg.cpuPct / plan.cpu * 100) : 0;
        const ramPct = plan.ramMb && agg.ramMb ? (agg.ramMb / plan.ramMb) * 100 : 0;
        const diskPct = plan.storageGb && agg.diskGb ? (agg.diskGb / plan.storageGb) * 100 : 0;

        const hot =
          cpuPct >= UsageService.USAGE_THRESHOLD_PCT
            ? { resource: 'cpu' as const, pct: cpuPct, used: agg.cpuPct, quota: plan.cpu }
            : ramPct >= UsageService.USAGE_THRESHOLD_PCT
            ? { resource: 'ram' as const, pct: ramPct, used: agg.ramMb, quota: plan.ramMb }
            : diskPct >= UsageService.USAGE_THRESHOLD_PCT
            ? { resource: 'disk' as const, pct: diskPct, used: agg.diskGb, quota: plan.storageGb }
            : null;

        if (!hot) continue;

        // Detect a noisy-neighbor effect: the node sharing this instance is
        // itself under heavy load, or the agent observes usage on the node that
        // we did not allocate to our own instances — meaning another workload
        // may be competing for CPU / disk I/O / network with this one.
        let noisyNeighbor = false;
        if (inst.nodeId) {
          try {
            const node = (await NodeModel.findById(inst.nodeId)
              .select('totalRamMb allocatedRamMb')
              .lean()) as unknown as any;
            if (node) {
              const meta: any = node.lastHeartbeatMeta || {};
              const observed = meta.usedRamMb ?? meta.ramUsedMb ?? 0;
              const allocated = node.allocatedRamMb ?? 0;
              const nodeRamPct = node.totalRamMb
                ? (observed / node.totalRamMb) * 100
                : 0;
              const unattributed = observed - allocated;
              noisyNeighbor =
                nodeRamPct > 85 || unattributed > 0.15 * node.totalRamMb;
            }
          } catch (err) {
            this.logger.error(
              `noisy-neighbor check failed for instance ${inst.id}: ${(err as Error).message}`,
            );
          }
        }

        const key = `usage:threshold:alert:${inst.id}`;
        const cooldown = (await this.redis.get(key)) as string | null;
        if (cooldown && now - parseInt(cooldown, 10) < UsageService.ALERT_COOLDOWN_MS) continue;
        await this.redis.set(key, String(now), 'EX', Math.ceil(UsageService.ALERT_COOLDOWN_MS / 1000));

        await this.notifications.usageThresholdExceeded({
          userId: inst.userId,
          instanceHostname: inst.hostname ?? '—',
          resource: hot.resource,
          usagePct: Math.round(hot.pct),
          used: hot.used,
          quota: hot.quota,
          noisyNeighbor,
        });
      } catch (err) {
        this.logger.error(`usage threshold check failed for instance ${inst.id}: ${(err as Error).message}`);
      }
    }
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
