import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Audit, CurrentUser, type AuthenticatedUser } from '@nairacloud/common';
import { AgentAuthService } from './agent-auth.service';
import { AgentOnly } from './agent-only.decorator';

class LookupCustomerQuery {
  @ApiPropertyOptional({ description: 'Customer user id' })
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional({ description: 'Customer email (case-insensitive)' })
  @IsOptional()
  @IsEmail()
  email?: string;
}

@ApiTags('CS Agent')
@ApiBearerAuth('bearer')
@AgentOnly()
@Controller('cs-agent')
export class CsAgentController {
  constructor(private readonly agents: AgentAuthService) {}

  @Get('customers')
  @Audit({ action: 'cs_agent.customer_lookup', resource: 'User' })
  @ApiOperation({
    summary:
      'Look up a customer by id or email (CS agent key only; no customer context header required)',
  })
  lookup(@CurrentUser() _user: AuthenticatedUser, @Query() q: LookupCustomerQuery) {
    return this.agents.lookupCustomer(q);
  }

  @Get('customers/:id')
  @Audit({ action: 'cs_agent.customer_summary', resource: 'User' })
  @ApiOperation({ summary: 'Customer account summary for the CS agent' })
  summary(@Param('id') id: string) {
    return this.agents.customerSummary(id);
  }
}
