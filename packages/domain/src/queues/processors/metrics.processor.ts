import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { QUEUES } from '@nairacloud/common';
import { UsageService } from '../../usage/usage.service';

@Processor(QUEUES.METRICS_ROLLUP)
export class MetricsRollupProcessor extends WorkerHost {
  private readonly logger = new Logger(MetricsRollupProcessor.name);

  constructor(private readonly usage: UsageService) {
    super();
  }

  async process(): Promise<void> {
    const n = await this.usage.rollupHourly();
    this.logger.log(`rolled up ${n} buckets`);
  }
}
