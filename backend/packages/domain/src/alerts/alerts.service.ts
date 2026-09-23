import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationModel, UserModel } from '@nairacloud/mongoose';
import { MailService } from '../mail/mail.service';
import { RealtimePublisher } from '../realtime/realtime.publisher';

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
}
