import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './app.module';
import { PostHogService } from '@nairacloud/domain';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['log', 'error', 'warn'],
  });

  const posthogService = app.get(PostHogService);
  const posthogClient = posthogService.getClient();
  if (posthogClient) {
    (global as any).posthog = posthogClient;
  }

  Logger.log('NairaCloud worker running (BullMQ processors)', 'Worker');
  app.enableShutdownHooks();
}

bootstrap();
