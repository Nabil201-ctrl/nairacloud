import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUES } from '@nairacloud/common';
import { BillingService } from '../../billing/billing.service';

@Processor(QUEUES.BILLING_WEBHOOKS)
export class BillingWebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(BillingWebhookProcessor.name);

  constructor(private readonly billing: BillingService) {
    super();
  }

  async process(job: Job<{ event: string; data: Record<string, any> }>): Promise<void> {
    this.logger.log(`webhook ${job.data.event} ref=${job.data.data?.reference}`);
    await this.billing.processWebhook(job.data);
  }
}
