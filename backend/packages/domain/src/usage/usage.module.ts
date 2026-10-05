import { Module } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { UsageController } from './usage.controller';
import { UsageService } from './usage.service';

@Module({
  controllers: [UsageController],
  providers: [UsageService, NotificationsService],
  exports: [UsageService],
})
export class UsageModule {}
