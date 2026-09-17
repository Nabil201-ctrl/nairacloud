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
   * Uses a Mongo aggregation-pipeline update ($expr) so free-capacity math is atomic.
   */
  async reserveCapacity(nodeId: string, ask: ResourceAsk): Promise<boolean> {
    const result = (await this.prisma.$runCommandRaw({
      update: 'Node',
      updates: [
        {
          q: {
            _id: nodeId,
            status: 'ONLINE',
            $expr: {
              $and: [
                {
                  $gte: [
                    { $subtract: ['$totalCpu', { $add: ['$reservedCpu', '$allocatedCpu'] }] },
                    ask.cpu,
                  ],
                },
                {
                  $gte: [
                    {
                      $subtract: ['$totalRamMb', { $add: ['$reservedRamMb', '$allocatedRamMb'] }],
                    },
                    ask.ramMb,
                  ],
                },
                {
                  $gte: [
                    {
                      $subtract: [
                        '$totalStorageGb',
                        { $add: ['$reservedStorageGb', '$allocatedStorageGb'] },
                      ],
                    },
                    ask.storageGb,
                  ],
                },
              ],
            },
          },
          u: [
            {
              $set: {
                allocatedCpu: { $add: ['$allocatedCpu', ask.cpu] },
                allocatedRamMb: { $add: ['$allocatedRamMb', ask.ramMb] },
                allocatedStorageGb: { $add: ['$allocatedStorageGb', ask.storageGb] },
                updatedAt: new Date(),
              },
            },
          ],
          multi: false,
        },
      ],
    })) as { n?: number; nModified?: number };

    return (result.nModified ?? result.n ?? 0) === 1;
  }

  async releaseCapacity(nodeId: string, ask: ResourceAsk): Promise<void> {
    await this.prisma.$runCommandRaw({
      update: 'Node',
      updates: [
        {
          q: { _id: nodeId },
          u: [
            {
              $set: {
                allocatedCpu: { $max: [0, { $subtract: ['$allocatedCpu', ask.cpu] }] },
                allocatedRamMb: { $max: [0, { $subtract: ['$allocatedRamMb', ask.ramMb] }] },
                allocatedStorageGb: {
                  $max: [0, { $subtract: ['$allocatedStorageGb', ask.storageGb] }],
                },
                updatedAt: new Date(),
              },
            },
          ],
          multi: false,
        },
      ],
    });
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
