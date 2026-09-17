import { Injectable, Logger } from '@nestjs/common';
import { NodeStatus, PrismaService } from '@nairacloud/prisma';
import { RealtimePublisher } from '../realtime/realtime.publisher';
import { AlertsService } from '../alerts/alerts.service';

@Injectable()
export class NodesService {
  private readonly logger = new Logger(NodesService.name);

  constructor(
    private readonly prisma: PrismaService,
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
  }) {
    const node = await this.prisma.node.upsert({
      where: { name: dto.name },
      update: {
        provider: dto.provider,
        region: dto.region,
        hostname: dto.hostname,
        agentVersion: dto.agentVersion,
        totalCpu: dto.totalCpu,
        totalRamMb: dto.totalRamMb,
        totalStorageGb: dto.totalStorageGb,
        reservedCpu: dto.reservedCpu,
        reservedRamMb: dto.reservedRamMb,
        reservedStorageGb: dto.reservedStorageGb,
        lastHeartbeatAt: new Date(),
        status: NodeStatus.ONLINE,
      },
      create: {
        ...dto,
        lastHeartbeatAt: new Date(),
        status: NodeStatus.ONLINE,
      },
    });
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
    },
  ) {
    const node = await this.prisma.node.findUnique({ where: { id } });
    if (!node) return null;
    const keep = node.status === NodeStatus.DRAINING || node.status === NodeStatus.MAINTENANCE;
    const next = keep ? node.status : NodeStatus.ONLINE;
    const updated = await this.prisma.node.update({
      where: { id },
      data: {
        lastHeartbeatAt: new Date(),
        lastHeartbeatMeta: snapshot,
        status: next,
      },
    });
    if (snapshot.ramUsedMb && node.totalRamMb && snapshot.ramUsedMb / node.totalRamMb > 0.85) {
      await this.alerts.admin('node.ram_high', `Node ${node.name} RAM > 85%`, { nodeId: id, snapshot });
    }
    return updated;
  }

  async watchdog(): Promise<{ degraded: number; offline: number }> {
    const now = Date.now();
    const nodes = await this.prisma.node.findMany({
      where: { status: { in: [NodeStatus.ONLINE, NodeStatus.DEGRADED] } },
    });
    let degraded = 0;
    let offline = 0;
    for (const node of nodes) {
      if (!node.lastHeartbeatAt) continue;
      const age = now - node.lastHeartbeatAt.getTime();
      if (age > 5 * 60_000 && node.status !== NodeStatus.OFFLINE) {
        await this.prisma.node.update({ where: { id: node.id }, data: { status: NodeStatus.OFFLINE } });
        await this.realtime.nodeStatus(node.id, NodeStatus.OFFLINE);
        await this.alerts.admin('node.offline', `Node ${node.name} is OFFLINE`, { nodeId: node.id });
        offline++;
      } else if (age > 60_000 && node.status === NodeStatus.ONLINE) {
        await this.prisma.node.update({ where: { id: node.id }, data: { status: NodeStatus.DEGRADED } });
        await this.realtime.nodeStatus(node.id, NodeStatus.DEGRADED);
        await this.alerts.admin('node.degraded', `Node ${node.name} is DEGRADED`, { nodeId: node.id });
        degraded++;
      }
    }
    return { degraded, offline };
  }

  private readonly safeSelect = {
    id: true,
    name: true,
    provider: true,
    region: true,
    hostname: true,
    agentVersion: true,
    ip: true,
    agentUrl: true,
    onboardError: true,
    onboardedAt: true,
    totalCpu: true,
    totalRamMb: true,
    totalStorageGb: true,
    reservedCpu: true,
    reservedRamMb: true,
    reservedStorageGb: true,
    allocatedCpu: true,
    allocatedRamMb: true,
    allocatedStorageGb: true,
    sellPlan: true,
    status: true,
    lastHeartbeatAt: true,
    lastHeartbeatMeta: true,
    createdAt: true,
    updatedAt: true,
    _count: { select: { instances: true } },
  } as const;

  list() {
    return this.prisma.node.findMany({ select: this.safeSelect, orderBy: { name: 'asc' } });
  }

  get(id: string) {
    return this.prisma.node.findUnique({
      where: { id },
      select: {
        ...this.safeSelect,
        instances: { select: { id: true, hostname: true, image: true, status: true, ip: true }, orderBy: { id: 'asc' } },
      },
    });
  }

  async drain(id: string) {
    const updated = await this.prisma.node.update({ where: { id }, data: { status: NodeStatus.DRAINING } });
    return this.toSafe(updated);
  }

  async maintenance(id: string) {
    const updated = await this.prisma.node.update({ where: { id }, data: { status: NodeStatus.MAINTENANCE } });
    return this.toSafe(updated);
  }

  private toSafe(node: Record<string, unknown>) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(this.safeSelect)) out[key] = node[key];
    return out;
  }
}
