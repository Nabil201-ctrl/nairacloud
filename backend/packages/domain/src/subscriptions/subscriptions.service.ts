import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AppError, JOBS, QUEUES, randomToken } from '@nairacloud/common';
import {
  InstanceModel,
  InstanceStatus,
  InvoiceModel,
  MongooseService,
  NodeModel,
  PaymentMethodModel,
  PaymentModel,
  PaymentStatus,
  PlanModel,
  SubscriptionModel,
  UserModel,
} from '@nairacloud/mongoose';
import { PaystackClient } from '../billing/paystack.client';
import { addMonth } from '../billing/billing-dates';
import { nextInvoiceNumber } from '../billing/billing.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsageService } from '../usage/usage.service';
import { AdapterRegistry } from '@nairacloud/provider-adapter';
import type { PricingLine } from '../pricing/pricing.types';

function invoiceLinesFromQuote(lines: PricingLine[]) {
  return lines.map((line) => ({
    code: line.code,
    label: line.label,
    quantity: line.quantity,
    unit: line.unit,
    unitPriceNgn: line.unitPriceNgn,
    amountNgn: line.amountNgn,
    plan: line.label,
    count: line.quantity,
  }));
}

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly db: MongooseService,
    private readonly paystack: PaystackClient,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
    private readonly adapters: AdapterRegistry,
    private readonly usage: UsageService,
    @InjectQueue(QUEUES.PROVISIONING) private readonly provisioning: Queue,
  ) {}

  async listForUser(userId: string) {
    const subs = await SubscriptionModel.find({ userId }).sort({ createdAt: -1 });
    return Promise.all(
      subs.map(async (sub) => {
        const plan = await PlanModel.findOne({ _id: sub.planId });
        const instance = await InstanceModel.findOne({ _id: sub.instanceId }).select({
          id: 1,
          hostname: 1,
          status: 1,
        });
        return {
          ...sub.toJSON(),
          plan: plan?.toJSON() ?? null,
          instance: instance
            ? { id: instance.id, hostname: instance.hostname, status: instance.status }
            : null,
        };
      }),
    );
  }

  async update(
    userId: string,
    id: string,
    dto: { action?: 'cancel' | 'upgrade' | 'downgrade'; planId?: string },
  ) {
    const sub = await SubscriptionModel.findOne({ _id: id, userId });
    if (!sub) throw new AppError('NOT_FOUND', 'Subscription not found', 404);
    if (dto.action === 'cancel') {
      await SubscriptionModel.updateOne(
        { _id: id },
        { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
      );
      return { message: 'Subscription cancelled at period end', id };
    }
    if ((dto.action === 'upgrade' || dto.action === 'downgrade') && dto.planId) {
      const plan = await PlanModel.findOne({ _id: dto.planId });
      if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);
      const oldPlan = await PlanModel.findOne({ _id: sub.planId });
      if (dto.action === 'upgrade' && oldPlan) {
        await this.notifications.planUpgrade({
          userId,
          oldPlanName: oldPlan.name,
          newPlanName: plan.name,
          oldPriceNgn: oldPlan.priceNgn,
          newPriceNgn: plan.priceNgn,
        });
      }
      await SubscriptionModel.updateOne({ _id: id }, { $set: { planId: plan.id } });
      await InstanceModel.updateOne({ _id: sub.instanceId }, { $set: { planId: plan.id } });
      return { message: `Plan changed to ${plan.name}`, plan: plan.toJSON() };
    }
    throw new AppError('BAD_REQUEST', 'Specify action=cancel|upgrade|downgrade', 400);
  }

  async dailySweep(): Promise<{
    charged: number;
    graced: number;
    suspended: number;
    deleted: number;
  }> {
    // Payments are currently disabled. Skip all auto-charge logic.
    return { charged: 0, graced: 0, suspended: 0, deleted: 0 };
  }

  async sendExpiryReminders(): Promise<{
    reminded: number;
    skipped: number;
  }> {
    // Payments are currently disabled. Skip all expiry reminders.
    return { reminded: 0, skipped: 0 };
  }

  private async enterGrace(sub: { id: string; userId: string }, instance: { hostname: string }) {
    const days = Number(this.config.get('GRACE_PERIOD_DAYS', 3));
    const graceEndsAt = new Date(Date.now() + days * 86400_000);
    await SubscriptionModel.updateOne({ _id: sub.id }, { $set: { status: 'GRACE', graceEndsAt } });
    await this.notifications.paymentFailed(sub.userId, instance.hostname, graceEndsAt);
  }
}
