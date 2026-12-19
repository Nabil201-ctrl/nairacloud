import { Module } from '@nestjs/common';
import { NodesModule } from '../nodes/nodes.module';
import { UsageModule } from '../usage/usage.module';
import { InstancesModule } from '../instances/instances.module';
import { BuildsModule } from '../builds/builds.module';
import { AgentHmacGuard } from './agent-hmac.guard';
import { InternalController } from './internal.controller';
import { PlatformPartnerService } from './platform-partner.service';

@Module({
  imports: [NodesModule, UsageModule, BuildsModule, InstancesModule],
  controllers: [InternalController],
  providers: [AgentHmacGuard, PlatformPartnerService],
})
export class InternalModule {}
