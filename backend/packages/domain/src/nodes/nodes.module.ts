import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { NodesService } from './nodes.service';

@Module({
  imports: [AlertsModule],
  providers: [NodesService],
  exports: [NodesService],
})
export class NodesModule {}
