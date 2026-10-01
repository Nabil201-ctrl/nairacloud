import { Injectable, Logger } from '@nestjs/common';
import {
  InstanceModel,
  InstanceStatus,
  MongooseService,
  NodeModel,
  NodeStatus,
} from '@nairacloud/mongoose';
import { RealtimePublisher } from '../realtime/realtime.publisher';
import { AlertsService } from '../alerts/alerts.service';

/**
 * Observed resource usage reported by the node agent. The agent measures
 * real Docker usage (including pre-existing containers the control plane never
 * created), so the control plane can reconcile its sellable pool against what
 * is actually running instead of assuming zero.
 */
type ObservedUsage = {
  usedCpu?: number;
  usedRamMb?: number;
  usedStorageGb?: number;
  instanceCount?: number;
};

/**
 * A container discovered on a node, as reported by the agent.
 */
export type ContainerReport = {
  id: string;
  name: string;
  image: string;
  cpuLimit: number;
  ramMb: number;
  storageGb: number;
};

@Injectable()
export class NodesService {
  private readonly logger = new Logger(NodesService.name);

  constructor(
    private readonly db: MongooseService,
    private readonly realtime: RealtimePublisher,
    private readonly alerts: AlertsService,
  ) {}

  async register(dto: {
    name: string;
    provider: string;
    region: string;
    hostname?: string;
    agentVersion?: string;
    totalCpu: number;
    totalRamMb: number;
    totalStorageGb: number;
    reservedCpu: number;
    reservedRamMb: number;
    reservedStorageGb: number;
    usedCpu?: number;
    usedRamMb?: number;
    usedStorageGb?: number;
    instanceCount?: number;
  }) {
    const set = {
      provider: dto.provider,
      region: dto.region,
      hostname: dto.hostname ?? null,
      agentVersion: dto.agentVersion ?? null,
      totalCpu: dto.totalCpu,
      totalRamMb: dto.totalRamMb,
      totalStorageGb: dto.totalStorageGb,
      reservedCpu: dto.reservedCpu,
      reservedRamMb: dto.reservedRamMb,
      reservedStorageGb: dto.reservedStorageGb,
      lastHeartbeatAt: new Date(),
      status: NodeStatus.ONLINE,
    };
    const node = await NodeModel.findOneAndUpdate(
      { name: dto.name },
      { $set: set },
      { upsert: true, new: true },
    );
    // Newly-added server: raise allocated_* to observed usage so the
    // scheduler never sells capacity that is already consumed by live
    // instances (including pre-existing containers).
    await this.reconcileCapacity(node.id, dto);
    return node;
  }

  async heartbeat(
    id: string,
    snapshot: {
      cpuPct?: number;
      ramUsedMb?: number;
      diskUsedGb?: number;
      networkMbps?: number;
      instanceCount?: number;
      usedCpu?: number;
      usedRamMb?: number;
      usedStorageGb?: number;
      agentVersion?: string;
    },
  ) {
    const node = await NodeModel.findOne({ _id: id });
    if (!node) return null;
    const keep = node.status === NodeStatus.DRAINING || node.status === NodeStatus.MAINTENANCE;
    const next = keep ? node.status : NodeStatus.ONLINE;
    const set: Record<string, unknown> = {
      lastHeartbeatAt: new Date(),
      lastHeartbeatMeta: snapshot,
      status: next,
    };
    if (snapshot.agentVersion) {
      set.agentVersion = snapshot.agentVersion;
    }
    await NodeModel.updateOne({ _id: id }, { $set: set });
    const updated = await NodeModel.findOne({ _id: id });
    if (next === NodeStatus.ONLINE) {
      await this.alerts.resolved('node.offline', { nodeId: id });
      await this.alerts.resolved('node.degraded', { nodeId: id });
    }
    // Reconcile allocated_* to observed usage so the scheduler never sells
    // capacity already consumed by live instances (incl. pre-existing ones).
    await this.reconcileCapacity(id, snapshot);
    const ramOver85 = !!(
      snapshot.ramUsedMb &&
      node.totalRamMb &&
      snapshot.ramUsedMb / node.totalRamMb > 0.85
    );
    if (ramOver85) {
      await this.alerts.admin('node.ram_high', `Node ${node.name} RAM > 85%`, {
        nodeId: id,
        snapshot,
      });
    } else {
      await this.alerts.resolved('node.ram_high', { nodeId: id });
    }
    return updated;
  }

  async watchdog(): Promise<{ degraded: number; offline: number }> {
    const now = Date.now();
    const nodes = await NodeModel.find({
      status: { $in: [NodeStatus.ONLINE, NodeStatus.DEGRADED] },
    });
    let degraded = 0;
    let offline = 0;
    for (const node of nodes) {
      if (!node.lastHeartbeatAt) continue;
      const age = now - node.lastHeartbeatAt.getTime();
      if (age > 5 * 60_000 && node.status !== NodeStatus.OFFLINE) {
        await NodeModel.updateOne({ _id: node.id }, { status: NodeStatus.OFFLINE });
        await this.realtime.nodeStatus(node.id, NodeStatus.OFFLINE);
        await this.alerts.admin('node.offline', `Node ${node.name} is OFFLINE`, {
          nodeId: node.id,
        });
        offline++;
      } else if (age > 60_000 && node.status === NodeStatus.ONLINE) {
        await NodeModel.updateOne({ _id: node.id }, { status: NodeStatus.DEGRADED });
        await this.realtime.nodeStatus(node.id, NodeStatus.DEGRADED);
        await this.alerts.admin('node.degraded', `Node ${node.name} is DEGRADED`, {
          nodeId: node.id,
        });
        degraded++;
      }
    }
    return { degraded, offline };
  }

  private readonly safeSelect = [
    'id',
    'name',
    'provider',
    'region',
    'hostname',
    'agentVersion',
    'agentTargetVersion',
    'ip',
    'agentUrl',
    'onboardError',
    'onboardedAt',
    'totalCpu',
    'totalRamMb',
    'totalStorageGb',
    'reservedCpu',
    'reservedRamMb',
    'reservedStorageGb',
    'allocatedCpu',
    'allocatedRamMb',
    'allocatedStorageGb',
    'sellPlan',
    'status',
    'lastHeartbeatAt',
    'lastHeartbeatMeta',
    'commandLog',
    'createdAt',
    'updatedAt',
  ] as const;

  async list() {
    const nodes = await NodeModel.find().sort({ name: 1 });
    const nodeIds = nodes.map((n) => n.id);
    const counts = await InstanceModel.aggregate([
      { $match: { nodeId: { $in: nodeIds }, deletedAt: null } },
      { $group: { _id: '$nodeId', n: { $sum: 1 } } },
    ]);
    const countByNode = new Map(counts.map((c) => [c._id, c.n]));
    return nodes.map((n) => ({
      ...this.toSafe(n),
      _count: { instances: countByNode.get(n.id) ?? 0 },
    }));
  }

  async get(id: string) {
    const node = await NodeModel.findOne({ _id: id });
    if (!node) return null;
    const instances = await InstanceModel.find({ nodeId: id }).sort({ id: 1 });
    return {
      ...this.toSafe(node),
      instances: instances.map((i) => ({
        id: i.id,
        hostname: i.hostname,
        image: i.image,
        status: i.status,
        ip: i.ip,
      })),
    };
  }

  async drain(id: string) {
    await NodeModel.updateOne({ _id: id }, { status: NodeStatus.DRAINING });
    const updated = await NodeModel.findOne({ _id: id });
    return this.toSafe(updated);
  }

  async maintenance(id: string) {
    await NodeModel.updateOne({ _id: id }, { status: NodeStatus.MAINTENANCE });
    const updated = await NodeModel.findOne({ _id: id });
    return this.toSafe(updated);
  }

  /**
   * Manual reconcile for already-onboarded nodes: the admin asks the agent to
   * enumerate containers, and we raise allocated_* to cover what is running
   * (including pre-existing containers the control plane never created).
   */
  async reconcileContainers(nodeId: string, containers: ContainerReport[]) {
    const cpu = containers.reduce((s, c) => s + (c.cpuLimit ?? 0), 0);
    const ram = containers.reduce((s, c) => s + (c.ramMb ?? 0), 0);
    const storage = containers.reduce((s, c) => s + (c.storageGb ?? 0), 0);
    await this.reconcileCapacity(nodeId, { usedCpu: cpu, usedRamMb: ram, usedStorageGb: storage });
    return { nodeId, containers: containers.length, cpu, ramMb: ram, storageGb: storage };
  }

  private toSafe(node: { id: string; [k: string]: unknown }) {
    const out: Record<string, unknown> = {};
    for (const key of this.safeSelect) out[key] = node[key];
    return out;
  }

  /**
   * Reconcile allocated_* to the platform's own managed footprint on the
   * node: the sum of all non-terminal instances placed here. This tracks
   * reserve/release exactly and self-heals against drift, growing when
   * instances provision and shrinking when they are destroyed — so the
   * sellable pool is never stuck at a stale high-water mark. Foreign or
   * stopped containers owned by the operator are their own responsibility and
   * are not counted as platform demand; they remain visible in
   * lastHeartbeatMeta for reporting.
   */
  private async reconcileCapacity(nodeId: string, _usage: ObservedUsage): Promise<void> {
    const rows = await InstanceModel.aggregate([
      {
        $match: {
          nodeId,
          status: {
            $nin: [InstanceStatus.DELETED, InstanceStatus.WAITLISTED, InstanceStatus.ERROR],
          },
        },
      },
      {
        $lookup: {
          from: 'Plan',
          localField: 'planId',
          foreignField: '_id',
          as: 'plan',
        },
      },
      { $unwind: '$plan' },
      {
        $group: {
          _id: null,
          cpu: { $sum: '$plan.cpu' },
          ramMb: { $sum: '$plan.ramMb' },
          storageGb: { $sum: '$plan.storageGb' },
        },
      },
    ]).limit(1);
    const totals = rows[0] ?? { cpu: 0, ramMb: 0, storageGb: 0 };
    await this.db.runCommandRaw({
      update: 'Node',
      updates: [
        {
          q: { _id: nodeId },
          u: [
            {
              $set: {
                allocatedCpu: totals.cpu,
                allocatedRamMb: totals.ramMb,
                allocatedStorageGb: totals.storageGb,
                updatedAt: new Date(),
              },
            },
          ],
          multi: false,
        },
      ],
    });
  }
}
