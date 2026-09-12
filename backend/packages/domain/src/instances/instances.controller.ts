import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  Audit,
  CurrentUser,
  PaginationQueryDto,
  type AuthenticatedUser,
} from '@nairacloud/common';
import { CreateInstanceDto, MetricsQueryDto, RebuildInstanceDto } from './dto/instance.dto';
import { InstancesService } from './instances.service';

@ApiTags('Instances')
@ApiCookieAuth('access-cookie')
@Controller('instances')
export class InstancesController {
  constructor(private readonly instances: InstancesService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'instance.create', resource: 'Instance' })
  @ApiOperation({
    summary: 'Create an instance in CREATING. Paid plans require checkout before provisioning.',
  })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateInstanceDto) {
    return this.instances.create(user.id, user.orgId, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.instances.list(user.id, q.page, q.limit);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.instances.get(user.id, id, user.role);
  }

  @Post(':id/start')
  @Audit({ action: 'instance.start', resource: 'Instance' })
  start(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.instances.start(user.id, id, user.role);
  }

  @Post(':id/stop')
  @Audit({ action: 'instance.stop', resource: 'Instance' })
  stop(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.instances.stop(user.id, id, user.role);
  }

  @Post(':id/restart')
  @Audit({ action: 'instance.restart', resource: 'Instance' })
  restart(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.instances.restart(user.id, id, user.role);
  }

  @Post(':id/rebuild')
  @Audit({ action: 'instance.rebuild', resource: 'Instance' })
  rebuild(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RebuildInstanceDto,
  ) {
    return this.instances.rebuild(user.id, id, dto.image, user.role);
  }

  @Delete(':id')
  @Audit({ action: 'instance.delete', resource: 'Instance' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.instances.remove(user.id, id, user.role);
  }

  @Get(':id/metrics')
  metrics(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query() q: MetricsQueryDto,
  ) {
    return this.instances.metrics(user.id, id, q.range ?? '1h', user.role);
  }

  @Get(':id/console-token')
  @ApiOperation({ summary: 'Short-lived token for the WS console session' })
  consoleToken(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.instances.consoleToken(user.id, id, user.role);
  }
}
