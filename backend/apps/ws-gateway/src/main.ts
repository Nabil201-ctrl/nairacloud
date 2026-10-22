import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ConfigService } from '@nestjs/config';
import { WsModule } from './app.module';
import * as Sentry from '@sentry/node';

async function bootstrap() {
  const app = await NestFactory.create(WsModule, { bufferLogs: true });
  app.useLogger(app.get('APP_LOGGER'));
  app.useWebSocketAdapter(new IoAdapter(app));

  const config = app.get(ConfigService);
  const sentryDsn = config.get<string>('SENTRY_DSN');
  if (sentryDsn) {
    Sentry.init({ dsn: sentryDsn, environment: config.get('NODE_ENV') });
  }

  const port = Number(config.get('WS_PORT', 3002));
  await app.listen(port, '0.0.0.0');
}

bootstrap();
