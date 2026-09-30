import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { GlobalExceptionFilter, TransformInterceptor, corsOrigins } from '@nairacloud/common';
import * as Sentry from '@sentry/node';
// Deep import: package exports require moduleResolution node16+, which this tsconfig does not use.
import { PostHogInterceptor } from 'posthog-node/dist/entrypoints/nestjs';
import { AppModule } from './app.module';
import { PostHogService } from '@nairacloud/domain';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const sentryDsn = config.get<string>('SENTRY_DSN');
  if (sentryDsn) {
    Sentry.init({ dsn: sentryDsn, environment: config.get('NODE_ENV') });
  }

  const posthogService = app.get(PostHogService);
  const posthogClient = posthogService.getClient();
  if (posthogClient) {
    (global as any).posthog = posthogClient;
    app.useGlobalInterceptors(
      new PostHogInterceptor(posthogClient, { captureExceptions: true }),
    );
  }

  const httpAdapter = app.getHttpAdapter().getInstance();
  httpAdapter.set('trust proxy', 1);

  app.use(
    helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }),
  );
  app.use(compression());
  app.use(cookieParser());

  const origins = corsOrigins(config.get('CORS_ORIGINS', config.get('FRONTEND_URL', '')));
  app.enableCors({
    origin: origins.length ? origins : true,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Request-Id',
      'X-POSTHOG-SESSION-ID',
      'X-POSTHOG-DISTINCT-ID',
    ],
    exposedHeaders: ['X-Request-Id', 'X-CSRF-Token'],
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix(config.get('API_PREFIX', 'v1'), {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'ready', method: RequestMethod.GET },
      { path: 'metrics', method: RequestMethod.GET },
      { path: 'docs', method: RequestMethod.GET },
      { path: 'docs-json', method: RequestMethod.GET },
      { path: 'openapi.json', method: RequestMethod.GET },
      { path: 'internal/{*path}', method: RequestMethod.ALL },
    ],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new TransformInterceptor());

  const swagger = new DocumentBuilder()
    .setTitle('NairaCloud API')
    .setDescription(
      [
        'Control plane HTTP API for NairaCloud Bootstrap Cloud.',
        '',
        '**Browser auth:** `POST /v1/auth/login` sets `nc_access` + `nc_refresh` (httpOnly) and `nc_csrf`.',
        'Send `X-CSRF-Token` on mutating requests. Call `POST /v1/auth/refresh` when the access cookie expires.',
        '',
        '**Programmatic auth:** `Authorization: Bearer nc_live_...` (no CSRF).',
        '',
        '**Payments:** never treat the Paystack redirect as success — only `charge.success` after signature verification flips state.',
        '',
        'Envelope: `{ success, data, meta?, error?, requestId }`.',
      ].join('\n'),
    )
    .setVersion('0.1.0')
    .addServer(config.get('APP_URL', 'http://localhost:3000'), 'API')
    .addCookieAuth(
      'nc_access',
      { type: 'apiKey', in: 'cookie', name: 'nc_access' },
      'access-cookie',
    )
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT or nc_live_' }, 'bearer')
    .addTag('Auth')
    .addTag('Users')
    .addTag('SSH Keys')
    .addTag('Plans')
    .addTag('Instances')
    .addTag('Billing')
    .addTag('Usage')
    .addTag('API Keys')
    .addTag('Support')
    .addTag('Referrals')
    .addTag('Public')
    .addTag('Admin')
    .addTag('Health')
    .build();

  const document = SwaggerModule.createDocument(app, swagger, { deepScanRoutes: true });

  // Interactive Swagger UI is opt-in (SWAGGER_UI=true). The raw
  // openapi.json (and docs-json) document is always served for codegen/consumers.
  if (config.get('SWAGGER_UI', 'true') === 'true') {
    SwaggerModule.setup('docs', app, document, {
      jsonDocumentUrl: 'openapi.json',
      swaggerOptions: { persistAuthorization: true, withCredentials: true },
    });
  } else {
    const server = app.getHttpAdapter().getInstance();
    server.get('/docs-json', (_req: any, res: any) => res.json(document));
    server.get('/openapi.json', (_req: any, res: any) => res.json(document));
  }

  const port = Number(config.get('API_PORT', 3000));
  await app.listen(port, '0.0.0.0');
}

bootstrap();
