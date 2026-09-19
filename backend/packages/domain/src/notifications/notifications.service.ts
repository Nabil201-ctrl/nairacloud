import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JOBS, QUEUES } from '@nairacloud/common';
import { PrismaService } from '@nairacloud/prisma';
import { MailService } from '../mail/mail.service';
import {
  instanceStatusEmail,
  invoiceEmail,
  paymentFailedEmail,
  suspensionEmail,
} from '../mail/templates';
import { RealtimePublisher } from '../realtime/realtime.publisher';

export interface InvoiceEmailInput {
  userId: string;
  number: string;
  amountNgn: number;
  currency?: string;
  planName: string;
  hostname: string;
  paidAt: Date;
  dashboardUrl: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly realtime: RealtimePublisher,
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly queue: Queue,
  ) {}

  async enqueueInApp(userId: string, type: string, title: string, body: string, metadata?: object) {
    await this.queue.add(JOBS.SEND_IN_APP, { userId, type, title, body, metadata });
  }

  async deliverInApp(userId: string, type: string, title: string, body: string, metadata?: object) {
    const settings = await this.prisma.notificationSettings.findUnique({ where: { userId } });
    if (settings && !settings.inAppAlerts) return;
    await this.prisma.notification.create({
      data: { userId, type, title, body, metadata: metadata as object | undefined },
    });
    await this.realtime.alert(userId, { type, title, body });
  }

  async invoicePaid(input: InvoiceEmailInput) {
    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      include: { notificationSettings: true },
    });
    if (!user) return;
    const tpl = invoiceEmail({
      name: user.name,
      ...input,
    });
    await this.deliverInApp(
      input.userId,
      'billing.invoice',
      tpl.subject,
      `Invoice ${input.number} for ${input.amountNgn} NGN — plan ${input.planName}`,
      { number: input.number, amountNgn: input.amountNgn, planName: input.planName, hostname: input.hostname },
    );
    if (user.notificationSettings?.emailBillingAlerts !== false) {
      try {
        await this.mail.send({ to: user.email, ...tpl });
      } catch (err) {
        this.logger.error(`invoice email failed for ${input.number}: ${err}`);
      }
    }
  }

  async instanceStatus(instanceId: string) {
    const instance = await this.prisma.instance.findUnique({
      where: { id: instanceId },
      include: { user: { include: { notificationSettings: true } } },
    });
    if (!instance) return;
    await this.realtime.instanceStatus(instance.id, instance.userId, instance.status);
    const tpl = instanceStatusEmail(instance.hostname, instance.status);
    await this.deliverInApp(instance.userId, 'instance.status', tpl.subject, tpl.text);
    if (instance.user.notificationSettings?.emailInstanceAlerts !== false) {
      await this.mail.send({ to: instance.user.email, ...tpl });
    }
  }

  async paymentFailed(userId: string, hostname: string, graceEndsAt: Date) {
    const tpl = paymentFailedEmail(hostname, graceEndsAt);
    await this.deliverInApp(userId, 'billing.failed', tpl.subject, tpl.text);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { notificationSettings: true },
    });
    if (user?.notificationSettings?.emailBillingAlerts !== false && user) {
      await this.mail.send({ to: user.email, ...tpl });
    }
  }

  async suspended(userId: string, hostname: string) {
    const tpl = suspensionEmail(hostname);
    await this.deliverInApp(userId, 'instance.suspended', tpl.subject, tpl.text);
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user) await this.mail.send({ to: user.email, ...tpl });
  }

  async list(userId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date() },
    });
    return { message: 'ok' };
  }
}
