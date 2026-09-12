import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@nairacloud/prisma';
import { MailService } from '../mail/mail.service';
import { RealtimePublisher } from '../realtime/realtime.publisher';

@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly realtime: RealtimePublisher,
  ) {}

  async admin(type: string, title: string, metadata?: object) {
    this.logger.warn(`ADMIN ALERT ${type}: ${title}`);
    await this.realtime.alert('admin', { type, title, metadata });
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN', status: 'ACTIVE' },
      select: { email: true, id: true },
    });
    for (const admin of admins) {
      await this.prisma.notification.create({
        data: { userId: admin.id, type, title, body: title, metadata: metadata as object },
      });
      await this.mail.send({
        to: admin.email,
        subject: `[NairaCloud] ${title}`,
        html: `<p>${title}</p><pre>${JSON.stringify(metadata ?? {}, null, 2)}</pre>`,
        text: title,
      });
    }
  }
}
