import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { MongooseService, NodeModel, NodeStatus, type Node } from '@nairacloud/mongoose';

export type ResourceAsk = { cpu: number; ramMb: number; storageGb: number };

export type ScheduleOpts = {
  userId?: string;
  /** Guest image (e.g. ubuntu-22.04). Required for Incus compatibility filter. */
  image?: string;
  /** Plan capability profile. DinD/full stay on Docker nodes. */
  capSet?: string;
};

export type ScheduleResult = { ok: true; node: Node } | { ok: false; reason: 'NO_CAPACITY' };

const INCUS_IMAGES = new Set(['ubuntu-22.04', 'ubuntu-24.04']);

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(private readonly db: MongooseService) {}

  /**
   * Best-fit: ONLINE nodes with enough free capacity, pick the one with the
   * most remaining RAM after allocation (reduces fragmentation).
   *
   * Public nodes (isPrivate=false) are always eligible.
   * Private nodes are eligible only when `userId` is in `privateAllowUserIds`.
   * Incus nodes only accept Ubuntu LTS images and non-DinD/non-full capSets.
   */
  async selectNode(
    ask: ResourceAsk,
    opts?: ScheduleOpts,
  ): Promise<ScheduleResult> {
    const userId = opts?.userId?.trim() || '';
    const nodes = await NodeModel.find({ status: NodeStatus.ONLINE });
    const eligible = nodes.filter((n) => {
      if (!(n as any).isPrivate) {
        return this.runtimeCompatible(n, opts);
      }
      if (!userId) return false;
      const allow = ((n as any).privateAllowUserIds as string[] | undefined) ?? [];
      if (!allow.includes(userId)) return false;
      return this.runtimeCompatible(n, opts);
    });
    const fitting = eligible.filter((n) => this.fits(n, ask));
    if (fitting.length === 0) {
      this.logger.warn(
        `NO_CAPACITY cpu=${ask.cpu} ram=${ask.ramMb} disk=${ask.storageGb} user=${userId || '-'} image=${opts?.image || '-'} capSet=${opts?.capSet || '-'}`,
      );
      return { ok: false, reason: 'NO_CAPACITY' };
    }
    // Prefer a private node the user is allowlisted on, then best-fit by free RAM.
    fitting.sort((a, b) => {
      const aPriv = !!(a as any).isPrivate;
      const bPriv = !!(b as any).isPrivate;
      if (aPriv !== bPriv) return aPriv ? -1 : 1;
      return this.freeRam(b, ask) - this.freeRam(a, ask);
    });
    return { ok: true, node: fitting[0] };
  }

  /**
   * Optimistic lock: bump allocated_* only if remaining capacity still covers ask.
   * Uses a Mongo aggregation-pipeline update ($expr) so free-capacity math is atomic.
   */
  async reserveCapacity(nodeId: string, ask: ResourceAsk): Promise<boolean> {
    const result = (await this.db.runCommandRaw({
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
    await this.db.runCommandRaw({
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

  async assertFitsOrThrow(ask: ResourceAsk, opts?: ScheduleOpts): Promise<Node> {
    const result = await this.selectNode(ask, opts);
    if (!result.ok) {
      throw new AppError(
        'NO_CAPACITY',
        'No node has capacity for this plan. You have been added to the waitlist.',
        409,
      );
    }
    return result.node;
  }

  /**
   * Docker nodes accept every current image/capSet.
   * Incus nodes accept only Ubuntu LTS guests and non-DinD / non-full profiles.
   */
  private runtimeCompatible(n: Node, opts?: ScheduleOpts): boolean {
    const runtime = ((n as { runtime?: string }).runtime || 'docker').toLowerCase();
    if (runtime !== 'incus') return true;
    const capSet = (opts?.capSet || 'minimal').toLowerCase();
    if (capSet === 'docker' || capSet === 'full') return false;
    const image = (opts?.image || '').toLowerCase();
    if (image && !INCUS_IMAGES.has(image)) return false;
    return true;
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
