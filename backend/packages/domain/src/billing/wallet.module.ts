import { Module } from '@nestjs/common';
import { PaystackClient } from './paystack.client';
import { WalletService } from './wallet.service';

@Module({
  providers: [WalletService, PaystackClient],
  exports: [WalletService, PaystackClient],
})
export class WalletModule {}
