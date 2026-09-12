import { Module } from '@nestjs/common';
import { InvoicesModule } from '../invoices/invoices.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { PaystackClient } from './paystack.client';

@Module({
  imports: [SubscriptionsModule, InvoicesModule],
  controllers: [BillingController],
  providers: [BillingService, PaystackClient],
  exports: [BillingService, PaystackClient],
})
export class BillingModule {}
