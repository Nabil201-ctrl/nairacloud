import { Module, forwardRef } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { InstancesModule } from '../instances/instances.module';
import { UsageController } from './usage.controller';
import { UsageService } from './usage.service';

@Module({
  imports: [forwardRef(() => InstancesModule)],
  controllers: [UsageController],
  providers: [UsageService, NotificationsService],
  exports: [UsageService],
})
export class UsageModule {}
