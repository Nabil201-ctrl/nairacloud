import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppError, Audit, CurrentUser, type AuthenticatedUser } from '@nairacloud/common';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';
import { toDeploymentDto } from '../deployments/dto/deployment.dto';
import { ProjectsService } from './projects.service';
import { CreateProjectDto, DeployProjectDto, UpdateProjectDto } from './dto/create-project.dto';

class PaginationDto {
  @ApiPropertyOptional({ example: 1 })
  @Type(() => Number)
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @Type(() => Number)
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}

@ApiTags('Projects (Deplogram)')
@ApiCookieAuth('access-cookie')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Audit({ action: 'project.list', resource: 'Project' })
  @ApiOperation({ summary: "List the current workspace's projects" })
  async list(@CurrentUser() user: AuthenticatedUser, @Query() _q: PaginationDto) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    return this.projects.listProjects(user.id, workspaceId);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'project.create', resource: 'Project' })
  @ApiOperation({
    summary: 'Create a project bound to a running NairaCloud instance (buy and run)',
  })
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateProjectDto) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    const result = await this.projects.createProject(user.id, workspaceId, user.orgId, {
      name: dto.name,
      repository: dto.repository,
      branch: dto.branch,
      runtime: dto.runtime,
      config: {
        buildCommand: dto.config.buildCommand ?? null,
        startCommand: dto.config.startCommand ?? null,
        port: dto.config.port ?? null,
        rootDirectory: dto.config.rootDirectory ?? null,
      },
      env: (dto.env ?? []).map((e) => ({ key: e.key, value: e.value ?? null })),
      targetInstanceId: dto.targetInstanceId,
    });
    return { project: result.project, deployment: toDeploymentDto(result.deployment) };
  }

  @Post(':id/deploy')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'project.deploy', resource: 'Project' })
  @ApiOperation({ summary: "Deploy the head of the project's branch" })
  async deploy(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: DeployProjectDto) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId) throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    return toDeploymentDto(await this.projects.deployProject(id, user.id, workspaceId, dto.targetInstanceId));
  }

  @Get(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Audit({ action: 'project.get', resource: 'Project' })
  @ApiOperation({ summary: 'Get one project (workspace-scoped)' })
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    const project = await this.projects.getProject(id, user.id, workspaceId);
    if (!project) throw new AppError('NOT_FOUND', 'Project not found', 404);
    return this.projects.summarize(project);
  }

  @Patch(':id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'project.update', resource: 'Project' })
  @ApiOperation({ summary: 'Update a project' })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    const updated = await this.projects.updateProject(id, user.id, workspaceId, {
      name: dto.name,
      branch: dto.branch,
      config: dto.config,
      env: dto.env?.map((e) => ({ key: e.key, value: e.value ?? null })),
    });
    if (!updated) throw new AppError('NOT_FOUND', 'Project not found', 404);
    return this.projects.summarize(updated);
  }

  @Delete(':id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Audit({ action: 'project.delete', resource: 'Project' })
  @ApiOperation({ summary: 'Delete a project' })
  async remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    await this.projects.deleteProject(id, user.id, workspaceId);
    return { deleted: true, id };
  }

  @Get('name/available')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Check whether a project name/URL is free in the workspace' })
  async nameAvailable(@CurrentUser() user: AuthenticatedUser, @Query('name') name?: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    if (!name) throw new AppError('VALIDATION_ERROR', 'name is required', 400);
    return this.projects.checkNameAvailability(user.id, workspaceId, name);
  }

  @Get(':id/env')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Audit({ action: 'project.env.list', resource: 'Project' })
  @ApiOperation({ summary: 'List project environment variables' })
  async env(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    return this.projects.getEnvVars(id, user.id, workspaceId);
  }

  @Post(':id/env')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Audit({ action: 'project.env.save', resource: 'Project' })
  @ApiOperation({ summary: 'Save project environment variables' })
  async saveEnv(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { env: { key: string; value: string | null }[] },
  ) {
    const workspaceId = (user as AuthenticatedUser & { workspaceId?: string }).workspaceId;
    if (!workspaceId)
      throw new AppError('WORKSPACE_REQUIRED', 'Workspace context is required', 400);
    return this.projects.saveEnvVars(id, user.id, workspaceId, body.env ?? []);
  }

}
