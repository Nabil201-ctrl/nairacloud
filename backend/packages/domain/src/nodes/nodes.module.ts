import { Module } from '@nestjs/common';
import { AlertsModule } from '../alerts/alerts.module';
import { NodesService } from './nodes.service';
import { NodeExportService } from '../node-export.service';

@Module({
  imports: [AlertsModule],
  providers: [NodesService, NodeExportService],
  exports: [NodesService, NodeExportService],
})
export class NodesModule {}
