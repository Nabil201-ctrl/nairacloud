import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(message: MailMessage): Promise<void> {
    const provider = this.config.get<string>('EMAIL_PROVIDER', 'console');
    if (provider === 'resend') {
      await this.sendResend(message);
      return;
    }
    this.logger.log(`[console-mail] to=${message.to} subject=${message.subject}\n${message.text ?? message.html}`);
  }

  private async sendResend(message: MailMessage): Promise<void> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('EMAIL_FROM');
    if (!apiKey) {
      this.logger.warn('RESEND_API_KEY missing; falling back to console');
      this.logger.log(`[console-mail] to=${message.to} subject=${message.subject}`);
      return;
    }
    await axios.post(
      'https://api.resend.com/emails',
      {
        from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      },
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );
  }
}
