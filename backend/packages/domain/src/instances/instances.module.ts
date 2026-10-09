import { Module, forwardRef } from '@nestjs/common';
import { WalletModule } from '../billing/wallet.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SecurityModule } from '../security/security.module';
import { InstancesController } from './instances.controller';
import { InstancesService } from './instances.service';

@Module({
  imports: [forwardRef(() => NotificationsModule), WalletModule, SecurityModule],
  controllers: [InstancesController],
  providers: [InstancesService],
  exports: [InstancesService],
})
export class InstancesModule {}
