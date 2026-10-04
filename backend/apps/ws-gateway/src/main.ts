import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Logger } from 'nestjs-pino';
import { ConfigService } from '@nestjs/config';
import { WsModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(WsModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.useWebSocketAdapter(new IoAdapter(app));

  const config = app.get(ConfigService);
  const port = Number(config.get('WS_PORT', 3002));
  await app.listen(port, '0.0.0.0');
}

bootstrap();
