import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppError, Audit, CurrentUser, type AuthenticatedUser } from '@nairacloud/common';
import { DeploymentsService } from './deployments.service';
import { RedeployDto, DeploymentDto } from './dto/deployment.dto';

@ApiTags('Deployments (Deplogram)')
@ApiCookieAuth('access-cookie')
@Controller('deployments')
export class DeploymentsController {
  constructor(private readonly deployments: DeploymentsService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Audit({ action: 'deployment.list', resource: 'Deployment' })
  @ApiOperation({ summary: "List the current workspace's deployments" })
  async list(@CurrentUser() user: AuthenticatedUser, @Query('projectId') projectId?: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    return this.deployments.listDeployments(user.id, workspaceId, projectId);
  }

  @Get(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Audit({ action: 'deployment.get', resource: 'Deployment' })
  @ApiOperation({ summary: 'Get one deployment (workspace-scoped)' })
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    const deployment = await this.deployments.getDeployment(id, user.id, workspaceId);
    if (!deployment) throw new AppError('NOT_FOUND', 'Deployment not found', 404);
    return this.toDto(deployment);
  }

  @Post(':id/redeploy')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'deployment.redeploy', resource: 'Deployment' })
  @ApiOperation({ summary: 'Redeploy a project' })
  async redeploy(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: RedeployDto,
  ) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    const deployment = await this.deployments.getDeployment(id, user.id, workspaceId);
    if (!deployment) throw new AppError('NOT_FOUND', 'Deployment not found', 404);
    const redeployed = await this.deployments.redeploy(
      user.id,
      workspaceId,
      user.orgId,
      deployment.projectId,
      { branch: dto.branch, trigger: dto.trigger },
    );
    return this.toDto(redeployed);
  }

  @Post(':id/rollback')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'deployment.rollback', resource: 'Deployment' })
  @ApiOperation({ summary: 'Roll back to the previous live release' })
  async rollback(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    const deployment = await this.deployments.getDeployment(id, user.id, workspaceId);
    if (!deployment) throw new AppError('NOT_FOUND', 'Deployment not found', 404);
    const rolled = await this.deployments.rollback(
      user.id,
      workspaceId,
      user.orgId,
      deployment.projectId,
    );
    return this.toDto(rolled);
  }

  @Get(':id/logs')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Audit({ action: 'deployment.logs', resource: 'Deployment' })
  @ApiOperation({ summary: 'Get build/deploy logs for a deployment' })
  async logs(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    return this.deployments.getLogs(id, user.id, workspaceId);
  }

  private toDto(deployment: any): DeploymentDto {
    return {
      id: deployment.id,
      projectId: deployment.projectId,
      projectName: deployment.projectName,
      runtime: deployment.runtime,
      state: deployment.state,
      live: deployment.live,
      commit: {
        sha: deployment.commit?.sha ?? '',
        message: deployment.commit?.message ?? '',
        branch: deployment.commit?.branch ?? '',
        author: deployment.commit?.author ?? { name: 'System', avatarUrl: null },
      },
      trigger: deployment.trigger,
      createdAt: deployment.createdAt.toISOString(),
      durationSeconds: deployment.durationSeconds ?? null,
      url: deployment.url ?? null,
      config: {
        runtimeVersion: deployment.config?.runtimeVersion ?? null,
        buildCommand: deployment.config?.buildCommand ?? null,
        startCommand: deployment.config?.startCommand ?? null,
        port: deployment.config?.port ?? null,
      },
      previousLiveId: deployment.previousLiveId ?? null,
      instanceId: deployment.instanceId ?? null,
    };
  }
}
