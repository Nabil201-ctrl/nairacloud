import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QUEUES } from '@nairacloud/common';

export const ALL_QUEUES = [
  QUEUES.PROVISIONING,
  QUEUES.BILLING_WEBHOOKS,
  QUEUES.SUBSCRIPTION_CRON,
  QUEUES.NOTIFICATIONS,
  QUEUES.METRICS_ROLLUP,
  QUEUES.NODE_HEARTBEAT_WATCHDOG,
];

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get('REDIS_HOST', 'localhost'),
          port: Number(config.get('REDIS_PORT', 6379)),
          password: config.get('REDIS_PASSWORD') || undefined,
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue(...ALL_QUEUES.map((name) => ({ name }))),
  ],
  exports: [BullModule],
})
export class QueueModule {}
