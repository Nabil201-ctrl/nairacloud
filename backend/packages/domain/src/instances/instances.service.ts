import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  ALLOWED_IMAGES,
  AppError,
  JOBS,
  QUEUES,
  REDIS_KEYS,
  CONSOLE_TOKEN_TTL_SECONDS,
  paginationMeta,
  randomToken,
} from '@nairacloud/common';
import { InstanceStatus, PlanStatus, PrismaService } from '@nairacloud/prisma';
import Redis from 'ioredis';
import { injectRedis } from '../redis/redis.module';
import { AdapterRegistry } from '@nairacloud/provider-adapter';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class InstancesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapters: AdapterRegistry,
    private readonly notifications: NotificationsService,
    @injectRedis() private readonly redis: Redis,
    @InjectQueue(QUEUES.PROVISIONING) private readonly provisioning: Queue,
  ) {}

  async create(
    userId: string,
    orgId: string,
    dto: { planId: string; hostname?: string; image: string; sshKeyId: string },
  ) {
    if (!ALLOWED_IMAGES.includes(dto.image as (typeof ALLOWED_IMAGES)[number])) {
      throw new AppError('INVALID_IMAGE', 'Image is not supported', 400);
    }
    const plan = await this.prisma.plan.findUnique({ where: { id: dto.planId } });
    if (!plan || plan.status === PlanStatus.DISABLED) {
      throw new AppError('PLAN_UNAVAILABLE', 'Plan is not available', 400);
    }
    const ssh = await this.prisma.sshKey.findFirst({ where: { id: dto.sshKeyId, userId } });
    if (!ssh) throw new AppError('NOT_FOUND', 'SSH key not found', 404);

    const hostname = dto.hostname ?? `vm-${randomToken(4)}`;
    const clash = await this.prisma.instance.findUnique({ where: { hostname } });
    if (clash) throw new AppError('HOSTNAME_TAKEN', 'Hostname already in use', 409);

    const instance = await this.prisma.instance.create({
      data: {
        userId,
        organizationId: orgId,
        planId: plan.id,
        hostname,
        image: dto.image,
        sshKeyId: ssh.id,
        status: InstanceStatus.CREATING,
      },
      include: { plan: true },
    });

    if (plan.priceNgn === 0) {
      await this.provisioning.add(
        JOBS.PROVISION_INSTANCE,
        { instanceId: instance.id },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
      );
    }

    return {
      instance,
      next:
        plan.priceNgn === 0
          ? { action: 'provisioning', message: 'Free plan — provisioning started' }
          : {
              action: 'checkout',
              message: 'Initialize payment via POST /v1/billing/checkout',
              instanceId: instance.id,
            },
    };
  }

  async list(userId: string, page: number, limit: number) {
    const where = { userId, deletedAt: null, status: { not: InstanceStatus.DELETED } };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.instance.count({ where }),
      this.prisma.instance.findMany({
        where,
        include: { plan: true, node: { select: { name: true, region: true, provider: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async get(userId: string, id: string, role?: string) {
    const instance = await this.prisma.instance.findUnique({
      where: { id },
      include: { plan: true, node: true, subscription: true },
    });
    if (!instance || instance.deletedAt) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    if (instance.userId !== userId && role !== 'ADMIN' && role !== 'SUPPORT') {
      throw new AppError('NOT_FOUND', 'Instance not found', 404);
    }
    return instance;
  }

  async start(userId: string, id: string, role?: string) {
    const instance = await this.requireRunningCapable(userId, id, role, [InstanceStatus.STOPPED]);
    await this.lifecycle(instance, 'start', InstanceStatus.RUNNING);
    return { message: 'Start requested', id };
  }

  async stop(userId: string, id: string, role?: string) {
    const instance = await this.requireRunningCapable(userId, id, role, [InstanceStatus.RUNNING]);
    await this.lifecycle(instance, 'stop', InstanceStatus.STOPPED);
    return { message: 'Stop requested', id };
  }

  async restart(userId: string, id: string, role?: string) {
    const instance = await this.requireRunningCapable(userId, id, role, [InstanceStatus.RUNNING]);
    await this.lifecycle(instance, 'restart', InstanceStatus.RUNNING);
    return { message: 'Restart requested', id };
  }

  async rebuild(userId: string, id: string, image: string, role?: string) {
    const instance = await this.requireRunningCapable(userId, id, role, [
      InstanceStatus.RUNNING,
      InstanceStatus.STOPPED,
    ]);
    await this.prisma.instance.update({
      where: { id },
      data: { status: InstanceStatus.REBUILDING, image },
    });
    await this.provisioning.add(
      JOBS.REBUILD_INSTANCE,
      { instanceId: id, image },
      { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
    );
    return { message: 'Rebuild queued', id };
  }

  async remove(userId: string, id: string, role?: string) {
    const instance = await this.get(userId, id, role);
    if (instance.status === InstanceStatus.DELETED) {
      throw new AppError('ALREADY_DELETED', 'Instance already deleted', 409);
    }
    await this.prisma.instance.update({
      where: { id },
      data: { status: InstanceStatus.DELETING },
    });
    await this.provisioning.add(
      JOBS.DELETE_INSTANCE,
      { instanceId: id },
      { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
    );
    return { message: 'Deletion queued', id };
  }

  async metrics(userId: string, id: string, range: '1h' | '24h' | '7d', role?: string) {
    await this.get(userId, id, role);
    const hours = range === '1h' ? 1 : range === '24h' ? 24 : 168;
    const since = new Date(Date.now() - hours * 3600 * 1000);
    const points = await this.prisma.usageMetric.findMany({
      where: { instanceId: id, timestamp: { gte: since } },
      orderBy: { timestamp: 'asc' },
      take: 2000,
    });
    return { range, points };
  }

  async consoleToken(userId: string, id: string, role?: string) {
    const instance = await this.get(userId, id, role);
    if (instance.status !== InstanceStatus.RUNNING) {
      throw new AppError('NOT_RUNNING', 'Console is only available when the instance is running', 409);
    }
    const token = randomToken(24);
    await this.redis.set(
      REDIS_KEYS.consoleToken(token),
      JSON.stringify({ instanceId: id, userId }),
      'EX',
      CONSOLE_TOKEN_TTL_SECONDS,
    );
    return { token, expiresIn: CONSOLE_TOKEN_TTL_SECONDS, namespace: '/ws' };
  }

  private async requireRunningCapable(
    userId: string,
    id: string,
    role: string | undefined,
    allowed: InstanceStatus[],
  ) {
    const instance = await this.get(userId, id, role);
    if (instance.status === InstanceStatus.SUSPENDED) {
      throw new AppError('SUSPENDED', 'Instance is suspended', 409);
    }
    if (!allowed.includes(instance.status)) {
      throw new AppError(
        'INVALID_STATE',
        `Cannot perform this action while instance is ${instance.status}`,
        409,
      );
    }
    if (!instance.nodeId || !instance.providerRef) {
      throw new AppError('NOT_PROVISIONED', 'Instance is not provisioned yet', 409);
    }
    return instance;
  }

  private async lifecycle(
    instance: {
      id: string;
      nodeId: string | null;
      providerRef: string | null;
      node?: { provider: string } | null;
    },
    op: 'start' | 'stop' | 'restart',
    next: InstanceStatus,
  ) {
    const node = instance.node ?? (await this.prisma.node.findUnique({ where: { id: instance.nodeId! } }));
    if (!node) throw new AppError('NODE_MISSING', 'Node is unavailable', 503);
    const adapter = this.adapters.forProvider(node.provider, instance.nodeId!);
    const ref = {
      instanceId: instance.id,
      nodeId: instance.nodeId!,
      provider: node.provider,
      externalId: instance.providerRef ?? instance.id,
    };
    if (op === 'start') await adapter.startInstance(ref);
    if (op === 'stop') await adapter.stopInstance(ref);
    if (op === 'restart') await adapter.restartInstance(ref);
    await this.prisma.instance.update({ where: { id: instance.id }, data: { status: next } });
    await this.notifications.instanceStatus(instance.id);
  }
}
