import { Module, forwardRef } from '@nestjs/common';
import { WalletModule } from '../billing/wallet.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { SecurityModule } from '../security/security.module';
import { UsageModule } from '../usage/usage.module';
import { InstancesController } from './instances.controller';
import { InstancesService } from './instances.service';

@Module({
  imports: [
    forwardRef(() => NotificationsModule),
    forwardRef(() => UsageModule),
    WalletModule,
    SecurityModule,
    ReferralsModule,
  ],
  controllers: [InstancesController],
  providers: [InstancesService],
  exports: [InstancesService],
})
export class InstancesModule {}
