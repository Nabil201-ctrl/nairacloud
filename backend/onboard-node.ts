import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './apps/api/src/app.module';
import { NodeOnboardingService } from './packages/domain/src/nodes/onboarding/node-onboarding.service';
import * as Sentry from '@sentry/node';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const config = app.get(ConfigService);
  const sentryDsn = config.get<string>('SENTRY_DSN');
  if (sentryDsn) {
    Sentry.init({ dsn: sentryDsn, environment: config.get('NODE_ENV') });
  }

  const onboarding = app.get(NodeOnboardingService);

  const node = await onboarding.onboard({
    name: 'contabo-eu-01',
    provider: 'contabo',
    region: 'eu-central',
    ip: '62.171.155.107',
    sshUser: 'root',
    sshPort: 22,
    sshPassword: 'isonines',
    // Capacity must be recorded or the scheduler treats the node as
    // unlimited (NaN) and waitlists every plan forever.
    cpu: 8,
    ramMb: 32768,
    storageGb: 500,
    reservedCpu: 1,
    reservedRamMb: 4096,
    reservedStorageGb: 50,
  });

  console.log('Node onboarded:', node);
  await app.close();
}

bootstrap().catch(console.error);
