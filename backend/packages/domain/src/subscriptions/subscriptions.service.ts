import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AppError, JOBS, QUEUES, randomToken } from '@nairacloud/common';
import {
  InstanceStatus,
  InvoiceStatus,
  PaymentStatus,
  PrismaService,
  SubStatus,
} from '@nairacloud/prisma';
import { PaystackClient } from '../billing/paystack.client';
import { WalletService } from '../billing/wallet.service';
import { addMonth } from '../billing/billing-dates';
import { NotificationsService } from '../notifications/notifications.service';
import { AdapterRegistry } from '@nairacloud/provider-adapter';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackClient,
    private readonly wallet: WalletService,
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

  async dailySweep(): Promise<{
    charged: number;
    walletCharged: number;
    graced: number;
    suspended: number;
    deleted: number;
    expiredFunding: number;
  }> {
    const expiredFunding = await this.wallet.expirePendingFunding();
    const walletFirst = Boolean(this.config.get('WALLET_FIRST_RENEWAL'));
    const now = new Date();
    const due = await this.prisma.subscription.findMany({
      where: { status: SubStatus.ACTIVE, nextBillingDate: { lte: now } },
      include: { user: true, plan: true, instance: true },
    });
    let charged = 0;
    let walletCharged = 0;
    let graced = 0;

    for (const sub of due) {
      if (sub.plan.priceNgn === 0) continue;

      const period = periodKey(sub.nextBillingDate);
      const walletPaymentRef = `wallet_renew_${sub.id}_${period}`;
      const walletDebitRef = `wallet_debit_renew_${sub.id}_${period}`;

      const already = await this.prisma.payment.findUnique({ where: { reference: walletPaymentRef } });
      if (already?.status === PaymentStatus.SUCCESS) {
        continue;
      }

      if (walletFirst) {
        try {
          const ok = await this.prisma.$transaction(async (tx) => {
            const existingPay = await tx.payment.findUnique({ where: { reference: walletPaymentRef } });
            if (existingPay?.status === PaymentStatus.SUCCESS) return true;

            const debited = await this.wallet.deductInTx(tx, {
              userId: sub.userId,
              amountNgn: sub.plan.priceNgn,
              reference: walletDebitRef,
              description: `Renewal ${sub.instance.hostname} (${sub.plan.name})`,
            });
            if (!debited) return false;

            if (!existingPay) {
              await tx.payment.create({
                data: {
                  userId: sub.userId,
                  subscriptionId: sub.id,
                  instanceId: sub.instanceId,
                  reference: walletPaymentRef,
                  amountNgn: sub.plan.priceNgn,
                  status: PaymentStatus.SUCCESS,
                },
              });
            } else {
              await tx.payment.update({
                where: { id: existingPay.id },
                data: { status: PaymentStatus.SUCCESS },
              });
            }

            const invoiceNumber = await nextInvoiceNumber(tx);
            await tx.invoice.create({
              data: {
                userId: sub.userId,
                subscriptionId: sub.id,
                paymentId: (
                  await tx.payment.findUniqueOrThrow({ where: { reference: walletPaymentRef } })
                ).id,
                amountNgn: sub.plan.priceNgn,
                status: InvoiceStatus.PAID,
                dueDate: new Date(),
                paidAt: new Date(),
                number: invoiceNumber,
              },
            });

            await tx.subscription.update({
              where: { id: sub.id },
              data: {
                nextBillingDate: addMonth(sub.nextBillingDate),
                status: SubStatus.ACTIVE,
                graceEndsAt: null,
              },
            });
            return true;
          });

          if (ok) {
            walletCharged++;
            charged++;
            const pay = await this.prisma.payment.findUnique({
              where: { reference: walletPaymentRef },
              select: { id: true },
            });
            const inv = pay?.id
              ? await this.prisma.invoice.findFirst({ where: { paymentId: pay.id }, select: { number: true } })
              : null;
            await this.notifications.invoicePaid({
              userId: sub.userId,
              number: inv?.number ?? `NC-${String(await this.prisma.invoice.count()).padStart(6, '0')}`,
              amountNgn: sub.plan.priceNgn,
              planName: sub.plan.name,
              hostname: sub.instance.hostname,
              paidAt: new Date(),
              dashboardUrl: `${this.config.get('FRONTEND_URL')}/dashboard/billing/invoices`,
            });
            continue;
          }
        } catch (err) {
          this.logger.error(`wallet renewal failed for ${sub.id}: ${err}`);
        }
      }

      const pm = await this.prisma.paymentMethod.findFirst({
        where: { userId: sub.userId, isDefault: true },
      });
      if (!pm) {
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
          await this.prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { reference },
              data: { status: PaymentStatus.SUCCESS, rawPayload: result.data as object },
            });
            const payment = await tx.payment.findUniqueOrThrow({ where: { reference } });
            const invoiceNumber = await nextInvoiceNumber(tx);
            await tx.invoice.create({
              data: {
                userId: sub.userId,
                subscriptionId: sub.id,
                paymentId: payment.id,
                amountNgn: sub.plan.priceNgn,
                status: InvoiceStatus.PAID,
                dueDate: new Date(),
                paidAt: new Date(),
                number: invoiceNumber,
              },
            });
            await tx.subscription.update({
              where: { id: sub.id },
              data: {
                nextBillingDate: addMonth(sub.nextBillingDate),
                status: SubStatus.ACTIVE,
                graceEndsAt: null,
              },
            });
          });
          charged++;
          const pay = await this.prisma.payment.findUnique({
            where: { reference },
            select: { id: true },
          });
          const inv = pay?.id
            ? await this.prisma.invoice.findFirst({ where: { paymentId: pay.id }, select: { number: true } })
            : null;
          await this.notifications.invoicePaid({
            userId: sub.userId,
            number: inv?.number ?? `NC-${String(await this.prisma.invoice.count()).padStart(6, '0')}`,
            amountNgn: sub.plan.priceNgn,
            planName: sub.plan.name,
            hostname: sub.instance.hostname,
            paidAt: new Date(),
            dashboardUrl: `${this.config.get('FRONTEND_URL')}/dashboard/billing/invoices`,
          });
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
    return {
      charged,
      walletCharged,
      graced,
      suspended,
      deleted: stale.length,
      expiredFunding,
    };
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

function periodKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}${m}`;
}

async function nextInvoiceNumber(tx: {
  invoice: { count: () => Promise<number> };
}): Promise<string> {
  const count = await tx.invoice.count();
  return `NC-${String(count + 1).padStart(6, '0')}`;
}
