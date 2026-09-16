import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { WalletModule } from '../billing/wallet.module';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [NotificationsModule, WalletModule],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
