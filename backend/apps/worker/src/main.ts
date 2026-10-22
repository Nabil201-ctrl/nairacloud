import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { WorkerModule } from './app.module';
import * as Sentry from '@sentry/node';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: false,
  });
  app.useLogger(app.get('APP_LOGGER'));

  const config = app.get(ConfigService);
  const sentryDsn = config.get<string>('SENTRY_DSN');
  if (sentryDsn) {
    Sentry.init({ dsn: sentryDsn, environment: config.get('NODE_ENV') });
  }

  const logger = app.get('APP_LOGGER');
  logger.log('NairaCloud worker running (BullMQ processors)', 'Worker');
  app.enableShutdownHooks();

  // Keep the process alive for BullMQ processors (no HTTP server like the API)
  setInterval(() => {}, 1000).unref();
}

bootstrap().catch((err) => {
  console.error('BOOTSTRAP ERROR:', err);
  process.exit(1);
});
