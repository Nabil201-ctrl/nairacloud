import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AppError, JOBS, QUEUES, randomToken } from '@nairacloud/common';
import {
  InstanceStatus,
  PaymentStatus,
  PrismaService,
  SubStatus,
} from '@nairacloud/prisma';
import { PaystackClient } from '../billing/paystack.client';
import { NotificationsService } from '../notifications/notifications.service';
import { AdapterRegistry } from '@nairacloud/provider-adapter';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackClient,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly adapters: AdapterRegistry,
    @InjectQueue(QUEUES.PROVISIONING) private readonly provisioning: Queue,
  ) {}

  listForUser(userId: string) {
    return this.prisma.subscription.findMany({
      where: { userId },
      include: { plan: true, instance: { select: { id: true, hostname: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(
    userId: string,
    id: string,
    dto: { action?: 'cancel' | 'upgrade' | 'downgrade'; planId?: string },
  ) {
    const sub = await this.prisma.subscription.findFirst({
      where: { id, userId },
      include: { instance: true, plan: true },
    });
    if (!sub) throw new AppError('NOT_FOUND', 'Subscription not found', 404);
    if (dto.action === 'cancel') {
      await this.prisma.subscription.update({
        where: { id },
        data: { status: SubStatus.CANCELLED, cancelledAt: new Date() },
      });
      return { message: 'Subscription cancelled at period end', id };
    }
    if ((dto.action === 'upgrade' || dto.action === 'downgrade') && dto.planId) {
      const plan = await this.prisma.plan.findUnique({ where: { id: dto.planId } });
      if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);
      await this.prisma.subscription.update({
        where: { id },
        data: { planId: plan.id },
      });
      await this.prisma.instance.update({
        where: { id: sub.instanceId },
        data: { planId: plan.id },
      });
      return { message: `Plan changed to ${plan.name}`, plan };
    }
    throw new AppError('BAD_REQUEST', 'Specify action=cancel|upgrade|downgrade', 400);
  }

  async dailySweep(): Promise<{ charged: number; graced: number; suspended: number; deleted: number }> {
    const now = new Date();
    const due = await this.prisma.subscription.findMany({
      where: { status: SubStatus.ACTIVE, nextBillingDate: { lte: now } },
      include: { user: true, plan: true, instance: true },
    });
    let charged = 0;
    let graced = 0;
    for (const sub of due) {
      const pm = await this.prisma.paymentMethod.findFirst({
        where: { userId: sub.userId, isDefault: true },
      });
      if (!pm || sub.plan.priceNgn === 0) {
        if (sub.plan.priceNgn === 0) continue;
        await this.enterGrace(sub);
        graced++;
        continue;
      }
      const reference = `nc_renew_${randomToken(10)}`;
      await this.prisma.payment.create({
        data: {
          userId: sub.userId,
          subscriptionId: sub.id,
          instanceId: sub.instanceId,
          reference,
          amountNgn: sub.plan.priceNgn,
          status: PaymentStatus.PENDING,
        },
      });
      try {
        const result = await this.paystack.chargeAuthorization({
          email: sub.user.email,
          amountKobo: sub.plan.priceNgn * 100,
          authorizationCode: pm.authorizationCode,
          reference,
        });
        if (result.status && result.data?.status === 'success') {
          await this.prisma.payment.update({
            where: { reference },
            data: { status: PaymentStatus.SUCCESS, rawPayload: result.data as object },
          });
          await this.prisma.subscription.update({
            where: { id: sub.id },
            data: { nextBillingDate: addMonth(sub.nextBillingDate), status: SubStatus.ACTIVE },
          });
          charged++;
        } else {
          await this.prisma.payment.update({
            where: { reference },
            data: { status: PaymentStatus.FAILED },
          });
          await this.enterGrace(sub);
          graced++;
        }
      } catch (err) {
        this.logger.error(err);
        await this.enterGrace(sub);
        graced++;
      }
    }

    const expiredGrace = await this.prisma.subscription.findMany({
      where: { status: SubStatus.GRACE, graceEndsAt: { lt: now } },
      include: { instance: { include: { node: true } } },
    });
    let suspended = 0;
    for (const sub of expiredGrace) {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { status: SubStatus.SUSPENDED },
      });
      await this.prisma.instance.update({
        where: { id: sub.instanceId },
        data: { status: InstanceStatus.SUSPENDED },
      });
      try {
        if (sub.instance.node && sub.instance.providerRef) {
          const adapter = this.adapters.forProvider(sub.instance.node.provider, sub.instance.node.id);
          await adapter.stopInstance({
            instanceId: sub.instance.id,
            nodeId: sub.instance.node.id,
            provider: sub.instance.node.provider,
            externalId: sub.instance.providerRef,
          });
        }
      } catch (err) {
        this.logger.warn(`stop on suspend failed: ${err}`);
      }
      await this.notifications.suspended(sub.userId, sub.instance.hostname);
      suspended++;
    }

    const deleteAfter = Number(this.config.get('SUSPEND_DELETE_AFTER_DAYS', 14));
    const cutoff = new Date(Date.now() - deleteAfter * 86400_000);
    const stale = await this.prisma.subscription.findMany({
      where: { status: SubStatus.SUSPENDED, updatedAt: { lt: cutoff } },
    });
    for (const sub of stale) {
      await this.provisioning.add(JOBS.DELETE_INSTANCE, { instanceId: sub.instanceId });
    }
    return { charged, graced, suspended, deleted: stale.length };
  }

  private async enterGrace(sub: { id: string; userId: string; instance: { hostname: string } }) {
    const days = Number(this.config.get('GRACE_PERIOD_DAYS', 3));
    const graceEndsAt = new Date(Date.now() + days * 86400_000);
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { status: SubStatus.GRACE, graceEndsAt },
    });
    await this.notifications.paymentFailed(sub.userId, sub.instance.hostname, graceEndsAt);
  }
}

function addMonth(from: Date): Date {
  const d = new Date(from);
  d.setMonth(d.getMonth() + 1);
  return d;
}
