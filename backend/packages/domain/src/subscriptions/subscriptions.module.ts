import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { WalletModule } from '../billing/wallet.module';
import { UsageModule } from '../usage/usage.module';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [NotificationsModule, WalletModule, UsageModule],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
