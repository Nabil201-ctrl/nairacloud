import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { NodeStatus, PrismaService, type Node } from '@nairacloud/prisma';

export type ResourceAsk = { cpu: number; ramMb: number; storageGb: number };

export type ScheduleResult =
  | { ok: true; node: Node }
  | { ok: false; reason: 'NO_CAPACITY' };

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Best-fit: ONLINE nodes with enough free capacity, pick the one with the
   * most remaining RAM after allocation (reduces fragmentation).
   */
  async selectNode(ask: ResourceAsk): Promise<ScheduleResult> {
    const nodes = await this.prisma.node.findMany({
      where: { status: NodeStatus.ONLINE },
    });
    const fitting = nodes.filter((n) => this.fits(n, ask));
    if (fitting.length === 0) {
      this.logger.warn(`NO_CAPACITY cpu=${ask.cpu} ram=${ask.ramMb} disk=${ask.storageGb}`);
      return { ok: false, reason: 'NO_CAPACITY' };
    }
    fitting.sort((a, b) => this.freeRam(b, ask) - this.freeRam(a, ask));
    return { ok: true, node: fitting[0] };
  }

  /**
   * Optimistic lock: bump allocated_* only if remaining capacity still covers ask.
   */
  async reserveCapacity(nodeId: string, ask: ResourceAsk): Promise<boolean> {
    const updated = await this.prisma.$executeRaw`
      UPDATE "Node"
      SET
        "allocatedCpu" = "allocatedCpu" + ${ask.cpu},
        "allocatedRamMb" = "allocatedRamMb" + ${ask.ramMb},
        "allocatedStorageGb" = "allocatedStorageGb" + ${ask.storageGb},
        "updatedAt" = NOW()
      WHERE id = ${nodeId}
        AND status = 'ONLINE'
        AND ("totalCpu" - "reservedCpu" - "allocatedCpu") >= ${ask.cpu}
        AND ("totalRamMb" - "reservedRamMb" - "allocatedRamMb") >= ${ask.ramMb}
        AND ("totalStorageGb" - "reservedStorageGb" - "allocatedStorageGb") >= ${ask.storageGb}
    `;
    return updated === 1;
  }

  async releaseCapacity(nodeId: string, ask: ResourceAsk): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "Node"
      SET
        "allocatedCpu" = GREATEST(0, "allocatedCpu" - ${ask.cpu}),
        "allocatedRamMb" = GREATEST(0, "allocatedRamMb" - ${ask.ramMb}),
        "allocatedStorageGb" = GREATEST(0, "allocatedStorageGb" - ${ask.storageGb}),
        "updatedAt" = NOW()
      WHERE id = ${nodeId}
    `;
  }

  async assertFitsOrThrow(ask: ResourceAsk): Promise<Node> {
    const result = await this.selectNode(ask);
    if (!result.ok) {
      throw new AppError(
        'NO_CAPACITY',
        'No node has capacity for this plan. You have been added to the waitlist.',
        409,
      );
    }
    return result.node;
  }

  private fits(n: Node, ask: ResourceAsk): boolean {
    return (
      n.totalCpu - n.reservedCpu - n.allocatedCpu >= ask.cpu &&
      n.totalRamMb - n.reservedRamMb - n.allocatedRamMb >= ask.ramMb &&
      n.totalStorageGb - n.reservedStorageGb - n.allocatedStorageGb >= ask.storageGb
    );
  }

  private freeRam(n: Node, ask: ResourceAsk): number {
    return n.totalRamMb - n.reservedRamMb - n.allocatedRamMb - ask.ramMb;
  }
}
