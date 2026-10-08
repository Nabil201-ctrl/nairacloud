import { Module, LoggerService, Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '@nairacloud/common';
import { MongooseModule } from '@nairacloud/mongoose';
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
import { ScrubbedLoggerService } from '@nairacloud/common';

class DefaultLogger implements LoggerService {
  private readonly logger = new Logger('Worker');
  log(message: any, ...optionalParams: any[]) {
    this.logger.log(message, ...optionalParams);
  }
  error(message: any, trace?: string, ...optionalParams: any[]) {
    this.logger.error(message, trace, ...optionalParams);
  }
  warn(message: any, ...optionalParams: any[]) {
    this.logger.warn(message, ...optionalParams);
  }
  debug(message: any, ...optionalParams: any[]) {
    this.logger.debug(message, ...optionalParams);
  }
  verbose(message: any, ...optionalParams: any[]) {
    this.logger.verbose(message, ...optionalParams);
  }
}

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
  ],
  providers: [
    RepeatableJobsBootstrap,
    {
      provide: 'SCRUBBED_LOGGER',
      useFactory: () => new ScrubbedLoggerService(new DefaultLogger()),
    },
    {
      provide: 'APP_LOGGER',
      useExisting: 'SCRUBBED_LOGGER',
    },
  ],
})
export class WorkerModule {}
