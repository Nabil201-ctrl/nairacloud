import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { NodesModule } from '../nodes/nodes.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { NodeOnboardingModule } from '../nodes/onboarding/node-onboarding.module';
import { ProvisioningModule } from '../provisioning/provisioning.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { UsageModule } from '../usage/usage.module';
import { BillingWebhookProcessor } from './processors/billing.processor';
import { HeartbeatWatchdogProcessor } from './processors/heartbeat.processor';
import { MetricsRollupProcessor } from './processors/metrics.processor';
import { NotificationsProcessor } from './processors/notifications.processor';
import { ProvisioningProcessor } from './processors/provisioning.processor';
import { SubscriptionCronProcessor } from './processors/subscription.processor';

@Module({
  imports: [
    ProvisioningModule,
    BillingModule,
    SubscriptionsModule,
    NotificationsModule,
    UsageModule,
    NodesModule,
    NodeOnboardingModule,
  ],
  providers: [
    ProvisioningProcessor,
    BillingWebhookProcessor,
    SubscriptionCronProcessor,
    NotificationsProcessor,
    MetricsRollupProcessor,
    HeartbeatWatchdogProcessor,
  ],
})
export class ProcessorsModule {}
