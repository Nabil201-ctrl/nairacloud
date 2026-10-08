import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: false,
  });
  app.useLogger(app.get('APP_LOGGER'));

  const logger = app.get('APP_LOGGER');
  logger.log('NairaCloud worker running (BullMQ processors)', 'Worker');
  app.enableShutdownHooks();
}

bootstrap();
