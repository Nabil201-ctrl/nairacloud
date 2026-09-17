import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError, aes256GcmDecrypt } from '@nairacloud/common';
import { InstanceStatus, PaymentStatus, PrismaService } from '@nairacloud/prisma';
import { AdapterRegistry } from '@nairacloud/provider-adapter';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimePublisher } from '../realtime/realtime.publisher';
import { SchedulerService } from '../scheduler/scheduler.service';

@Injectable()
export class ProvisioningService {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
    private readonly adapters: AdapterRegistry,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimePublisher,
    private readonly config: ConfigService,
  ) {}

  async provision(instanceId: string): Promise<void> {
    const instance = await this.prisma.instance.findUnique({
      where: { id: instanceId },
      include: { plan: true, sshKey: true, user: true },
    });
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);

    if (instance.plan.priceNgn > 0) {
      const paid = await this.prisma.payment.findFirst({
        where: { instanceId, status: PaymentStatus.SUCCESS },
      });
      if (!paid) {
        throw new AppError('PAYMENT_REQUIRED', 'Payment has not succeeded', 402);
      }
    }

    await this.progress(instance.id, instance.userId, 'scheduling');
    const ask = {
      cpu: instance.plan.cpu,
      ramMb: instance.plan.ramMb,
      storageGb: instance.plan.storageGb,
    };
    const selected = await this.scheduler.selectNode(ask);
    if (!selected.ok) {
      await this.prisma.instance.update({
        where: { id: instance.id },
        data: { status: InstanceStatus.WAITLISTED },
      });
      await this.prisma.waitlistEntry.upsert({
        where: { instanceId: instance.id },
        update: { status: 'waiting' },
        create: {
          userId: instance.userId,
          instanceId: instance.id,
          planId: instance.planId,
        },
      });
      await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.WAITLISTED);
      this.logger.warn(`instance ${instance.id} waitlisted (NO_CAPACITY)`);
      return;
    }

    await this.progress(instance.id, instance.userId, 'reserving-capacity');
    const reserved = await this.scheduler.reserveCapacity(selected.node.id, ask);
    if (!reserved) {
      throw new AppError('NO_CAPACITY', 'Lost reservation race; retry', 409);
    }

    try {
      await this.prisma.instance.update({
        where: { id: instance.id },
        data: { nodeId: selected.node.id, status: InstanceStatus.BOOTING },
      });
      await this.progress(instance.id, instance.userId, 'creating-runtime');

      const adapter = this.adapterFor(selected.node);
      const ref = await adapter.createInstance({
        instanceId: instance.id,
        hostname: instance.hostname,
        image: instance.image,
        cpu: instance.plan.cpu,
        ramMb: instance.plan.ramMb,
        storageGb: instance.plan.storageGb,
        sshPublicKey: instance.sshKey.publicKey,
        nodeId: selected.node.id,
      });

      await this.prisma.instance.update({
        where: { id: instance.id },
        data: {
          status: InstanceStatus.RUNNING,
          ip: ref.ip ?? undefined,
          sshPort: ref.sshPort ?? undefined,
          providerRef: ref.externalId,
        },
      });
      await this.prisma.waitlistEntry.updateMany({
        where: { instanceId: instance.id },
        data: { status: 'fulfilled', fulfilledAt: new Date() },
      });
      await this.progress(instance.id, instance.userId, 'running');
      await this.notifications.instanceStatus(instance.id);
    } catch (err) {
      this.logger.error(err);
      await this.scheduler.releaseCapacity(selected.node.id, ask);
      await this.prisma.instance.update({
        where: { id: instance.id },
        data: {
          status: InstanceStatus.ERROR,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
      });
      await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.ERROR);
      throw err;
    }
  }

  async destroy(instanceId: string): Promise<void> {
    const instance = await this.prisma.instance.findUnique({
      where: { id: instanceId },
      include: { plan: true, node: true },
    });
    if (!instance) return;
    if (instance.node && instance.providerRef) {
      try {
        const adapter = this.adapterFor(instance.node);
        await adapter.deleteInstance({
          instanceId: instance.id,
          nodeId: instance.node.id,
          provider: instance.node.provider,
          externalId: instance.providerRef,
        });
      } catch (err) {
        this.logger.warn(`deleteInstance failed: ${err}`);
      }
      await this.scheduler.releaseCapacity(instance.node.id, {
        cpu: instance.plan.cpu,
        ramMb: instance.plan.ramMb,
        storageGb: instance.plan.storageGb,
      });
    }
    await this.prisma.instance.update({
      where: { id: instance.id },
      data: { status: InstanceStatus.DELETED, deletedAt: new Date() },
    });
    await this.prisma.subscription.updateMany({
      where: { instanceId: instance.id, status: { not: 'CANCELLED' } },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
    await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.DELETED);
  }

  async rebuild(instanceId: string, image: string): Promise<void> {
    const instance = await this.prisma.instance.findUnique({
      where: { id: instanceId },
      include: { node: true },
    });
    if (!instance?.node || !instance.providerRef) {
      throw new AppError('NOT_PROVISIONED', 'Instance is not provisioned', 409);
    }
    const adapter = this.adapterFor(instance.node);
    await adapter.rebuildInstance(
      {
        instanceId: instance.id,
        nodeId: instance.node.id,
        provider: instance.node.provider,
        externalId: instance.providerRef,
      },
      image,
    );
    await this.prisma.instance.update({
      where: { id: instance.id },
      data: { status: InstanceStatus.RUNNING, image },
    });
    await this.notifications.instanceStatus(instance.id);
  }

  private async progress(instanceId: string, userId: string, step: string) {
    await this.realtime.provisioningProgress(instanceId, userId, step);
  }

  /** Resolve a ProviderAdapter for a node, honoring its persisted agentUrl/secret. */
  private adapterFor(node: { id: string; provider: string; agentUrl?: string | null; agentHmacSecret?: string | null }) {
    let hmacSecret: string | undefined;
    if (node.agentHmacSecret) {
      hmacSecret = aes256GcmDecrypt(node.agentHmacSecret, this.config.get<string>('ONBOARD_ENC_KEY', ''));
    }
    return this.adapters.forNode({
      id: node.id,
      provider: node.provider,
      agentUrl: node.agentUrl ?? undefined,
      hmacSecret,
    });
  }
}
