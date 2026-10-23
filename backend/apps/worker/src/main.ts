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
    Sentry.init({
      dsn: sentryDsn,
      environment: config.get<string>('NODE_ENV') ?? 'production',
      release: config.get<string>('SENTRY_RELEASE') ?? undefined,
      tracesSampleRate: Number(config.get<string>('SENTRY_TRACES_SAMPLE_RATE') ?? '0.1'),
      sendDefaultPii: false,
      integrations: [
        Sentry.onUncaughtExceptionIntegration(),
        Sentry.onUnhandledRejectionIntegration(),
        Sentry.mongooseIntegration(),
        Sentry.redisIntegration(),
      ],
      beforeSend(event) {
        const req = event.request;
        if (req?.headers) {
          const scrubbed = { ...req.headers };
          for (const key of Object.keys(scrubbed)) {
            if (/authorization|cookie|set-cookie|x-csrf|secret|token/i.test(key)) {
              scrubbed[key] = '[ Scrubbed ]';
            }
          }
          req.headers = scrubbed;
        }
        return event;
      },
    });
  }

  const logger = app.get('APP_LOGGER');
  logger.log('NairaCloud worker running (BullMQ processors)', 'Worker');
  app.enableShutdownHooks();

  // Keep the process alive for BullMQ processors (no HTTP server like the API)
  setInterval(() => {}, 1000);
}

bootstrap().catch((err) => {
  console.error('BOOTSTRAP ERROR:', err);
  process.exit(1);
});
