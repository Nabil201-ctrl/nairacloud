import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JOBS, QUEUES } from '@nairacloud/common';

@Injectable()
export class RepeatableJobsBootstrap implements OnModuleInit {
  private readonly logger = new Logger(RepeatableJobsBootstrap.name);

  constructor(
    @InjectQueue(QUEUES.SUBSCRIPTION_CRON) private readonly subCron: Queue,
    @InjectQueue(QUEUES.NODE_HEARTBEAT_WATCHDOG) private readonly watchdog: Queue,
    @InjectQueue(QUEUES.METRICS_ROLLUP) private readonly rollup: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.subCron.add(
      JOBS.LIFECYCLE_SWEEP,
      {},
      { repeat: { pattern: '0 3 * * *' }, jobId: 'subscription-daily' },
    );
    await this.watchdog.add(
      JOBS.HEARTBEAT_WATCHDOG,
      {},
      { repeat: { every: 30_000 }, jobId: 'heartbeat-watchdog' },
    );
    await this.rollup.add(
      JOBS.ROLLUP_METRICS,
      {},
      { repeat: { every: 60 * 60 * 1000 }, jobId: 'metrics-hourly' },
    );
    this.logger.log('Repeatable jobs registered');
  }
}
