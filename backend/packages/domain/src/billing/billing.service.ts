import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import {
  AppError,
  JOBS,
  QUEUES,
  REDIS_KEYS,
  paginationMeta,
  randomToken,
} from '@nairacloud/common';
import {
  InstanceStatus,
  InvoiceStatus,
  PaymentStatus,
  PrismaService,
  SubStatus,
} from '@nairacloud/prisma';
import { injectRedis } from '../redis/redis.module';
import { PaystackClient } from './paystack.client';
import { WalletService } from './wallet.service';
import { addMonth } from './billing-dates';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackClient,
    private readonly wallet: WalletService,
    private readonly config: ConfigService,
    @injectRedis() private readonly redis: Redis,
    @InjectQueue(QUEUES.BILLING_WEBHOOKS) private readonly webhooks: Queue,
    @InjectQueue(QUEUES.PROVISIONING) private readonly provisioning: Queue,
    private readonly notifications: NotificationsService,
  ) {}

  async checkout(userId: string, instanceId: string) {
    const instance = await this.prisma.instance.findFirst({
      where: { id: instanceId, userId },
      include: { plan: true, user: true },
    });
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    if (instance.plan.priceNgn === 0) {
      throw new AppError('NO_PAYMENT_NEEDED', 'Free plan does not require checkout', 400);
    }
    const existingPaid = await this.prisma.payment.findFirst({
      where: { instanceId, status: PaymentStatus.SUCCESS },
    });
    if (existingPaid) {
      throw new AppError('ALREADY_PAID', 'This instance is already paid', 409);
    }

    const reference = `nc_${randomToken(12)}`;
    await this.prisma.payment.create({
      data: {
        userId,
        instanceId,
        reference,
        amountNgn: instance.plan.priceNgn,
        status: PaymentStatus.PENDING,
      },
    });

    const init = await this.paystack.initialize({
      email: instance.user.email,
      amountKobo: instance.plan.priceNgn * 100,
      reference,
      callbackUrl: `${this.config.get('FRONTEND_URL')}/billing/callback`,
      metadata: { instanceId, userId, planId: instance.planId },
    });
    return {
      authorization_url: init.authorization_url,
      access_code: init.access_code,
      reference,
      publicKey: this.config.get('PAYSTACK_PUBLIC_KEY'),
    };
  }

  /**
   * Fast-ack webhook: verify signature, enqueue, return 200.
   * State is only flipped by the worker after idempotent processing.
   */
  async enqueueWebhook(rawBody: Buffer, signature: string | undefined) {
    if (!this.paystack.verifySignature(rawBody, signature)) {
      throw new AppError('INVALID_SIGNATURE', 'Paystack signature mismatch', 401);
    }
    const payload = JSON.parse(rawBody.toString('utf8')) as {
      event: string;
      data: { reference?: string };
    };
    await this.webhooks.add(
      JOBS.PROCESS_WEBHOOK,
      { event: payload.event, data: payload.data, raw: payload },
      { attempts: 5, backoff: { type: 'exponential', delay: 2000 }, jobId: payload.data?.reference },
    );
    return { received: true };
  }

  async processWebhook(payload: { event: string; data: Record<string, any> }) {
    const reference: string | undefined = payload.data?.reference;
    if (!reference) return;
    const lock = await this.redis.set(REDIS_KEYS.webhookLock(reference), '1', 'EX', 60, 'NX');
    if (!lock) {
      this.logger.warn(`webhook lock miss for ${reference}`);
      return;
    }
    try {
      if (payload.event === 'charge.success') {
        const walletTx = await this.prisma.walletTransaction.findUnique({
          where: { reference },
        });
        if (walletTx) {
          await this.wallet.processWalletWebhook(reference);
          return;
        }
        await this.onChargeSuccess(reference, payload.data);
      } else if (
        payload.event === 'charge.failed' ||
        payload.data?.status === 'failed'
      ) {
        const walletTx = await this.prisma.walletTransaction.findUnique({
          where: { reference },
        });
        if (walletTx) {
          await this.wallet.failFunding(reference);
          return;
        }
        await this.onChargeFailed(reference, payload.data);
      }
    } finally {
      await this.redis.del(REDIS_KEYS.webhookLock(reference));
    }
  }

  async onChargeSuccess(reference: string, data: Record<string, any>) {
    const payment = await this.prisma.payment.findUnique({ where: { reference } });
    if (!payment) {
      this.logger.error(`payment not found for reference ${reference}`);
      return;
    }
    if (payment.status === PaymentStatus.SUCCESS) return;

    const verified = await this.paystack.verify(reference);
    if (verified.status !== 'success') {
      this.logger.warn(`verify() did not confirm success for ${reference}`);
      return;
    }

    const expectedKobo = payment.amountNgn * 100;
    const currencyOk = !verified.currency || verified.currency.toUpperCase() === 'NGN';
    const amountOk = verified.amount === expectedKobo;
    if (!amountOk || !currencyOk) {
      this.logger.error(
        `payment.amount_mismatch ref=${reference} expected=${expectedKobo} paid=${verified.amount} currency=${verified.currency}`,
      );
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          rawPayload: {
            ...(typeof data === 'object' && data ? data : {}),
            amount_mismatch: {
              reason: 'amount_mismatch',
              expectedKobo,
              paidKobo: verified.amount,
              currency: verified.currency ?? null,
            },
          },
        },
      });
      return;
    }

    const auth = verified.authorization;
    const checkoutInvoice: { number: string; hostname: string; planName: string } = {
      number: '',
      hostname: '',
      planName: '',
    };
    let checkoutPaid = false;
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCESS,
          rawPayload: data,
          authorizationCode: auth?.authorization_code,
        },
      });

      if (auth?.authorization_code && auth.reusable) {
        const existing = await tx.paymentMethod.findFirst({
          where: { userId: payment.userId, authorizationCode: auth.authorization_code },
        });
        if (!existing) {
          await tx.paymentMethod.updateMany({
            where: { userId: payment.userId, isDefault: true },
            data: { isDefault: false },
          });
          await tx.paymentMethod.create({
            data: {
              userId: payment.userId,
              authorizationCode: auth.authorization_code,
              last4: auth.last4 ?? '0000',
              cardType: auth.card_type ?? 'unknown',
              bank: auth.bank,
              expMonth: auth.exp_month,
              expYear: auth.exp_year,
              reusable: true,
              isDefault: true,
            },
          });
        }
      }

      if (payment.instanceId) {
        const instance = await tx.instance.findUnique({
          where: { id: payment.instanceId },
          include: { plan: true, subscription: true },
        });
        if (instance && !instance.subscription) {
          const sub = await tx.subscription.create({
            data: {
              userId: payment.userId,
              instanceId: instance.id,
              planId: instance.planId,
              status: SubStatus.ACTIVE,
              nextBillingDate: addMonth(new Date()),
            },
          });
          await tx.payment.update({
            where: { id: payment.id },
            data: { subscriptionId: sub.id },
          });
          const number = await nextInvoiceNumber(tx);
          await tx.invoice.create({
            data: {
              userId: payment.userId,
              subscriptionId: sub.id,
              paymentId: payment.id,
              amountNgn: payment.amountNgn,
              status: InvoiceStatus.PAID,
              dueDate: new Date(),
              paidAt: new Date(),
              number,
            },
          });
          checkoutInvoice.number = number;
          checkoutInvoice.hostname = instance.hostname;
          checkoutInvoice.planName = instance.plan.name;
          checkoutPaid = true;
        } else if (instance?.subscription) {
          await tx.subscription.update({
            where: { id: instance.subscription.id },
            data: {
              status: SubStatus.ACTIVE,
              nextBillingDate: addMonth(instance.subscription.nextBillingDate),
              graceEndsAt: null,
            },
          });
          await tx.payment.update({
            where: { id: payment.id },
            data: { subscriptionId: instance.subscription.id },
          });
          if (instance.status === InstanceStatus.SUSPENDED) {
            await tx.instance.update({
              where: { id: instance.id },
              data: { status: InstanceStatus.STOPPED },
            });
          }
        }
      }
    });

    if (checkoutPaid) {
      await this.notifications.invoicePaid({
        userId: payment.userId,
        number: checkoutInvoice.number,
        amountNgn: payment.amountNgn,
        planName: checkoutInvoice.planName,
        hostname: checkoutInvoice.hostname,
        paidAt: new Date(),
        dashboardUrl: `${this.config.get('FRONTEND_URL')}/dashboard/billing/invoices`,
      });
    }

    const refreshed = await this.prisma.payment.findUnique({ where: { id: payment.id } });
    if (refreshed?.instanceId) {
      const instance = await this.prisma.instance.findUnique({
        where: { id: refreshed.instanceId },
      });
      if (instance && instance.status === InstanceStatus.CREATING) {
        await this.provisioning.add(
          JOBS.PROVISION_INSTANCE,
          { instanceId: instance.id },
          { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
        );
      }
    }
  }

  async onChargeFailed(reference: string, data: Record<string, any>) {
    const payment = await this.prisma.payment.findUnique({ where: { reference } });
    if (!payment || payment.status === PaymentStatus.SUCCESS) return;
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.FAILED, rawPayload: data },
    });
  }

  async retryVerification(reference: string) {
    const verified = await this.paystack.verify(reference);
    if (verified.status === 'success') {
      await this.onChargeSuccess(reference, verified);
      return { status: 'SUCCESS' };
    }
    return { status: verified.status };
  }

  async listPayments(page: number, limit: number, userId?: string) {
    const where = userId ? { userId } : {};
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const items = rows.map((p) => {
      const raw = (p.rawPayload ?? {}) as Record<string, any>;
      const channel =
        raw?.channel ??
        raw?.data?.channel ??
        raw?.authorization?.channel ??
        (p.reference.startsWith('wallet_') ? 'wallet' : '—');
      const statusMap: Record<string, string> = {
        SUCCESS: 'Success',
        FAILED: 'Failed',
        PENDING: 'Pending',
      };
      return {
        id: p.id,
        reference: p.reference,
        customerId: p.userId,
        amount: p.amountNgn,
        amountNgn: p.amountNgn,
        status: statusMap[p.status] ?? p.status,
        channel: typeof channel === 'string' ? channel : '—',
        webhookAt: p.updatedAt.toISOString(),
        createdAt: p.createdAt.toISOString(),
      };
    });
    return { items, meta: paginationMeta(page, limit, total) };
  }

  async listPaymentMethods(userId: string) {
    return this.prisma.paymentMethod.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        last4: true,
        cardType: true,
        bank: true,
        expMonth: true,
        expYear: true,
        isDefault: true,
        createdAt: true,
      },
    });
  }

  async addPaymentMethodPlaceholder() {
    throw new AppError(
      'USE_CHECKOUT',
      'Add a card by completing checkout; Paystack authorization is stored on success',
      400,
    );
  }

  async deletePaymentMethod(userId: string, id: string) {
    const pm = await this.prisma.paymentMethod.findFirst({ where: { id, userId } });
    if (!pm) throw new AppError('NOT_FOUND', 'Payment method not found', 404);
    await this.prisma.paymentMethod.delete({ where: { id } });
    return { message: 'Payment method removed' };
  }
}

async function nextInvoiceNumber(tx: { invoice: { count: () => Promise<number> } }): Promise<string> {
  const count = await tx.invoice.count();
  return `NC-${String(count + 1).padStart(6, '0')}`;
}
