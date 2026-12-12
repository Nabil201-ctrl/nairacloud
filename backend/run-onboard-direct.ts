import { NestFactory } from '@nestjs/core';
import { AppModule } from './apps/api/src/app.module';
import { NodeOnboardingProcessor } from './packages/domain/src/nodes/onboarding/node-onboarding.processor';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const processor = app.get(NodeOnboardingProcessor);
  
  console.log('Calling process() for node_vmi3753191...');
  const result = await processor.process({
    id: 'onboard-node_vmi3753191',
    name: 'node-onboard',
    data: { nodeId: 'node_vmi3753191' },
    opts: {},
  } as any);
  
  console.log('Result:', JSON.stringify(result));
  await app.close();
}

bootstrap().catch(e => { console.error(e); process.exit(1); });
