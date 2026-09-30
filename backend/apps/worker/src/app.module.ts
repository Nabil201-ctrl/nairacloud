import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '@nairacloud/common';
import { MongooseModule } from '@nairacloud/mongoose';
import { ProviderAdapterModule } from '@nairacloud/provider-adapter';
import {
  MailModule,
  NotificationsModule,
  PostHogModule,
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
    MongooseModule,
    RedisModule,
    MailModule,
    QueueModule,
    RealtimeModule,
    ProviderAdapterModule,
    NotificationsModule,
    ProcessorsModule,
    PostHogModule,
  ],
  providers: [RepeatableJobsBootstrap],
})
export class WorkerModule {}
