/**
 * Manual onboarding helper (no secrets committed).
 *
 * Usage:
 *   ONBOARD_NAME=contabo-eu-01 ONBOARD_PROVIDER=contabo ONBOARD_REGION=eu-central \
 *   ONBOARD_IP=1.2.3.4 ONBOARD_USER=root ONBOARD_PORT=22 ONBOARD_PASSWORD=... \
 *   node onboard-node.js
 *
 * Credentials are read from the environment and are never printed.
 */
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('./dist/apps/api/main.js');
const { NodeOnboardingService } = require('./dist/apps/api/main.js');

async function bootstrap() {
  const required = ['ONBOARD_NAME', 'ONBOARD_IP', 'ONBOARD_PASSWORD'];
  for (const k of required) {
    if (!process.env[k]) {
      console.error(`Missing env ${k}`);
      process.exit(1);
    }
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const onboarding = app.get(NodeOnboardingService);

  const node = await onboarding.onboard({
    name: process.env.ONBOARD_NAME,
    provider: process.env.ONBOARD_PROVIDER,
    region: process.env.ONBOARD_REGION,
    ip: process.env.ONBOARD_IP,
    sshUser: process.env.ONBOARD_USER || 'root',
    sshPort: Number(process.env.ONBOARD_PORT || 22),
    sshPassword: process.env.ONBOARD_PASSWORD,
    runtime: process.env.ONBOARD_RUNTIME,
  });

  console.log('Node onboarded:', node.name, node.status);
  await app.close();
}

bootstrap().catch(console.error);
