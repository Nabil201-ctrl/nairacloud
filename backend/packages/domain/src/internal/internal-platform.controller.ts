import { BadRequestException, Controller, ForbiddenException, Get, Param, Query, UseGuards } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public, SkipCsrf } from '@nairacloud/common';
import { UsageService } from '../usage/usage.service';
import { DeplogramServiceHmacGuard } from './deplogram-service-hmac.guard';

@ApiExcludeController()
@Public()
@SkipCsrf()
@UseGuards(DeplogramServiceHmacGuard)
@Controller('internal/v1/platform/workspaces/:workspaceId/organizations/:organizationId/telemetry')
export class InternalPlatformController {
  constructor(private readonly usage: UsageService) {}

  private assertWorkspacePrincipal(workspaceId: string, organizationId: string): void {
    const expected = `dplg_${createHash('sha256').update(workspaceId).digest('hex').slice(0, 40)}`;
    if (organizationId !== expected) {
      // Do not disclose whether a workspace or organization exists.
      throw new ForbiddenException('Invalid workspace service principal');
    }
  }

  @Get('usage')
  async usageSnapshot(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
  ) {
    this.assertWorkspacePrincipal(workspaceId, organizationId);
    return this.usage.platformWorkspaceUsage(workspaceId, organizationId);
  }

  @Get('usage/series')
  async usageSeries(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Query('range') range = '24h',
  ) {
    this.assertWorkspacePrincipal(workspaceId, organizationId);
    const allowed = ['realtime', '1h', '24h', '7d', '30d'];
    if (!allowed.includes(range)) throw new BadRequestException('Unsupported usage range');
    return this.usage.series('deplogram-service', range as 'realtime' | '1h' | '24h' | '7d' | '30d', workspaceId);
  }
}
