import { Module, forwardRef } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaystackModule } from '../billing/paystack.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { SchedulerModule } from '../scheduler/scheduler.module';
import { SecurityModule } from '../security/security.module';
import { UsageModule } from '../usage/usage.module';
import { InstancesController } from './instances.controller';
import { InstancesService } from './instances.service';
import { InstanceWorkspaceGuard } from './instance-workspace.guard';

@Module({
  imports: [
    forwardRef(() => NotificationsModule),
    forwardRef(() => UsageModule),
    PaystackModule,
    SecurityModule,
    ReferralsModule,
    SchedulerModule,
  ],
  controllers: [InstancesController],
  providers: [InstancesService, InstanceWorkspaceGuard],
  exports: [InstancesService],
})
export class InstancesModule {}
