import { NestFactory } from '@nestjs/core';
import { AppModule } from './apps/api/src/app.module';
import { NodeOnboardingService } from './packages/domain/src/nodes/onboarding/node-onboarding.service';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const onboarding = app.get(NodeOnboardingService);
  const nodeId = 'node_vmi3753191';
  console.log(`Re-onboarding node ${nodeId}...`);
  const result = await onboarding.retryOnboard(nodeId);
  console.log('Re-onboard queued:', { id: result._id, name: result.name, ip: result.ip, status: result.status });
  await app.close();
}

bootstrap().catch(e => { console.error(e); process.exit(1); });
