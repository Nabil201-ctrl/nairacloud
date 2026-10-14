const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./dist/apps/api/main.js');
const { NodeOnboardingService } = require('./packages/domain/src/nodes/onboarding/node-onboarding.service');

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const onboarding = app.get(NodeOnboardingService);
  
  const node = await onboarding.onboard({
    name: 'contabo-eu-01',
    provider: 'contabo',
    region: 'eu-central',
    ip: '62.171.155.107',
    sshUser: 'root',
    sshPort: 22,
    sshPassword: 'isonines',
  });
  
  console.log('Node onboarded:', node);
  await app.close();
}

bootstrap().catch(console.error);
