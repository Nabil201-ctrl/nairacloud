import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '@nairacloud/common';
import { PrismaModule } from '@nairacloud/prisma';
import { ProviderAdapterModule } from '@nairacloud/provider-adapter';
import {
  MailModule,
  NotificationsModule,
  ProcessorsModule,
  QueueModule,
  RedisModule,
  RealtimeModule,
  RepeatableJobsBootstrap,
} from '@nairacloud/domain';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    RedisModule,
    MailModule,
    QueueModule,
    RealtimeModule,
    ProviderAdapterModule,
    NotificationsModule,
    ProcessorsModule,
  ],
  providers: [RepeatableJobsBootstrap],
})
export class WorkerModule {}
