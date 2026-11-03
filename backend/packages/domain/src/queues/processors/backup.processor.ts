import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { JOBS, QUEUES } from '@nairacloud/common';
import { BackupsService } from '../../backups/backups.service';

@Processor(QUEUES.BACKUPS, { concurrency: 2 })
export class BackupProcessor extends WorkerHost {
  private readonly logger = new Logger(BackupProcessor.name);

  constructor(private readonly backups: BackupsService) {
    super();
  }

  async process(job: Job<{ backupId: string }>): Promise<void> {
    this.logger.log(`job=${job.name} backup=${job.data.backupId}`);
    if (job.name !== JOBS.BACKUP_INSTANCE) {
      this.logger.warn(`unknown backups job ${job.name}`);
      return;
    }
    await this.backups.runBackupJob(job.data.backupId);
  }
}
