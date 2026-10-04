import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['log', 'error', 'warn'],
  });

  Logger.log('NairaCloud worker running (BullMQ processors)', 'Worker');
  app.enableShutdownHooks();
}

bootstrap();
