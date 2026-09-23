import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AlertEmailCooldownModel, NotificationModel, UserModel } from '@nairacloud/mongoose';
import { MailService } from '../mail/mail.service';
import { RealtimePublisher } from '../realtime/realtime.publisher';

/**
 * Email cadence for a single alert episode: the first mail goes out
 * immediately, then at most one resend after 30 minutes, 3 hours and a
 * further 3 hours while the issue persists. `resolved()` clears the state
 * so the next episode starts with an immediate email again.
 */
const RESEND_DELAYS = [30 * 60_000, 3 * 3_600_000, 3 * 3_600_000];
const MAX_SENDS = RESEND_DELAYS.length + 1;
// If an alert stays silent for this long, a new trigger starts a new episode.
const RESET_AFTER = 24 * 3_600_000;

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly mail: MailService,
    private readonly realtime: RealtimePublisher,
    private readonly config: ConfigService,
  ) {}

  async admin(type: string, title: string, metadata?: object) {
    this.logger.warn(`ADMIN ALERT ${type}: ${title}`);
    await this.realtime.alert('admin', { type, title, metadata });
    const admins = await UserModel.find({ role: 'ADMIN', status: 'ACTIVE' });
    for (const admin of admins) {
      await NotificationModel.create({
        userId: admin.id,
        type,
        title,
        body: title,
        metadata: metadata as object,
      });
    }
    if (!(await this.emailDue(type, metadata))) return;
    const override = this.config.get<string>('ADMIN_ALERT_EMAIL');
    const recipients = override ? [override] : admins.map((a) => a.email);
    for (const email of recipients) {
      try {
        await this.mail.send({
          to: email,
          subject: `[NairaCloud] ${title}`,
          html: `<p>${title}</p><pre>${JSON.stringify(metadata ?? {}, null, 2)}</pre>`,
          text: title,
        });
      } catch (err) {
        // A provider outage/quota must never fail the caller (e.g. a node
        // heartbeat) just because the alert email could not be delivered.
        this.logger.error(`Failed to send ADMIN ALERT email to ${email}: ${(err as Error).message}`);
      }
    }
  }

  async resolved(type: string, metadata?: object) {
    await AlertEmailCooldownModel.deleteOne({ key: this.cooldownKey(type, metadata) }).catch(() => undefined);
  }

  private cooldownKey(type: string, metadata?: object): string {
    const nodeId = (metadata as { nodeId?: string } | undefined)?.nodeId;
    return nodeId ? `${type}:${nodeId}` : type;
  }

  /** Returns true when an email should go out for this alert episode. */
  private async emailDue(type: string, metadata?: object): Promise<boolean> {
    const key = this.cooldownKey(type, metadata);
    const now = Date.now();
    const state = await AlertEmailCooldownModel.findOne({ key }).catch(() => null);
    if (!state || now - (state.lastSentAt?.getTime() ?? 0) > RESET_AFTER) {
      await AlertEmailCooldownModel.updateOne(
        { key },
        { $set: { sentCount: 1, lastSentAt: new Date(), updatedAt: new Date() } },
        { upsert: true },
      ).catch(() => undefined);
      return true;
    }
    if (state.sentCount >= MAX_SENDS) return false;
    const delay = RESEND_DELAYS[state.sentCount - 1];
    if (delay === undefined || now - state.lastSentAt.getTime() < delay) return false;
    await AlertEmailCooldownModel.updateOne(
      { _id: state.id },
      { $set: { sentCount: state.sentCount + 1, lastSentAt: new Date(), updatedAt: new Date() } },
    ).catch(() => undefined);
    return true;
  }
}
