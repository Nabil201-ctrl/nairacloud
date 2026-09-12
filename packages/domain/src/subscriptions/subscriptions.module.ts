import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaystackClient } from '../billing/paystack.client';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  imports: [NotificationsModule],
  providers: [SubscriptionsService, PaystackClient],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
