import { Module } from '@nestjs/common';
import { AgentAuthService } from './agent-auth.service';
import { AgentMutationGuard } from './agent-mutation.guard';
import { CsAgentController } from './cs-agent.controller';

@Module({
  controllers: [CsAgentController],
  providers: [AgentAuthService, AgentMutationGuard],
  exports: [AgentAuthService, AgentMutationGuard],
})
export class CsAgentModule {}
