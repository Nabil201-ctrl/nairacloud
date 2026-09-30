import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Logger } from 'nestjs-pino';
import { ConfigService } from '@nestjs/config';
import { WsModule } from './app.module';
import { PostHogService } from '@nairacloud/domain';

async function bootstrap() {
  const app = await NestFactory.create(WsModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.useWebSocketAdapter(new IoAdapter(app));

  const posthogService = app.get(PostHogService);
  const posthogClient = posthogService.getClient();
  if (posthogClient) {
    (global as any).posthog = posthogClient;
  }

  const config = app.get(ConfigService);
  const port = Number(config.get('WS_PORT', 3002));
  await app.listen(port, '0.0.0.0');
}

bootstrap();
