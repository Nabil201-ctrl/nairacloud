import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { WalletService } from './wallet.service';
import { PaystackClient } from './paystack.client';

@Module({
  imports: [SubscriptionsModule, InvoicesModule, NotificationsModule],
  controllers: [BillingController],
  providers: [BillingService, WalletService, PaystackClient],
  exports: [BillingService, WalletService, PaystackClient],
})
export class BillingModule {}
