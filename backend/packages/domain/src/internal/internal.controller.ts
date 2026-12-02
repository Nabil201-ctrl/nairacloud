import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { AppError, Public, rawResponse, SkipCsrf } from '@nairacloud/common';
import { AgentJobModel, AgentJobStatus, AgentReleaseModel } from '@nairacloud/mongoose';
import { InstanceModel, PlanModel } from '@nairacloud/mongoose';
import { NodesService } from '../nodes/nodes.service';
import { UsageService } from '../usage/usage.service';
import { AgentHmacGuard } from './agent-hmac.guard';

type LeanDoc = Record<string, unknown>;

class RegisterDto {
  @IsString() name!: string;
  @IsString() provider!: string;
  @IsString() region!: string;
  @IsOptional() @IsString() hostname?: string;
  @IsOptional() @IsString() agentVersion?: string;
  @IsNumber() totalCpu!: number;
  @IsNumber() totalRamMb!: number;
  @IsNumber() totalStorageGb!: number;
  @IsNumber() reservedCpu!: number;
  @IsNumber() reservedRamMb!: number;
  @IsNumber() reservedStorageGb!: number;
  @IsOptional() @IsNumber() usedCpu?: number;
  @IsOptional() @IsNumber() usedRamMb?: number;
  @IsOptional() @IsNumber() usedStorageGb?: number;
  @IsOptional() @IsNumber() instanceCount?: number;
}

class HeartbeatInstanceDto {
  @IsString() id!: string;
  @IsOptional() @IsNumber() sshPort?: number;
  @IsOptional() @IsString() image?: string;
  @IsOptional() @IsString() hostname?: string;
}

class HeartbeatDto {
  @IsOptional() @IsNumber() cpuPct?: number;
  @IsOptional() @IsNumber() ramUsedMb?: number;
  @IsOptional() @IsNumber() diskUsedGb?: number;
  @IsOptional() @IsNumber() networkMbps?: number;
  @IsOptional() @IsNumber() instanceCount?: number;
  @IsOptional() @IsNumber() usedCpu?: number;
  @IsOptional() @IsNumber() usedRamMb?: number;
  @IsOptional() @IsNumber() usedStorageGb?: number;
  @IsOptional() @IsString() agentVersion?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HeartbeatInstanceDto)
  instances?: HeartbeatInstanceDto[];
}

class MetricsPushDto {
  @IsString() instanceId!: string;
  @IsNumber() cpuPct!: number;
  @IsNumber() ramMb!: number;
  @IsNumber() diskGb!: number;
  @IsNumber() networkMb!: number;
  @IsOptional() @IsNumber() networkInMb?: number;
  @IsOptional() @IsNumber() networkOutMb?: number;
  @IsOptional() @IsNumber() diskIoMb?: number;
  @IsOptional() @IsNumber() pids?: number;
}

// ── Deplogram control-plane DTOs ──────────────────────────────────────────

class CreateInstanceDto {
  @IsString() planId!: string;
  @IsString() image!: string;
  @IsOptional() @IsString() imageType?: 'os' | 'app';
  @IsOptional() @IsString() hostname?: string;
  @IsOptional() @IsString() region?: string;
  @IsOptional() @IsString() authMethod?: 'ssh-key' | 'password';
  @IsOptional() @IsString() rootPassword?: string;
  @IsOptional() env?: Record<string, string>;
  @IsOptional() managedServices?: string[];
}

class InstanceActionDto {
  @IsString() action!: 'start' | 'stop' | 'restart';
}

@ApiExcludeController()
@Public()
@SkipCsrf()
@UseGuards(AgentHmacGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly nodes: NodesService,
    private readonly usage: UsageService,
  ) {}

  // ── node agent endpoints (existing) ─────────────────────────────────────

  @Post('nodes/register')
  register(@Body() dto: RegisterDto) {
    return this.nodes.register(dto);
  }

  @Post('nodes/:id/heartbeat')
  heartbeat(@Param('id') id: string, @Body() dto: HeartbeatDto) {
    return this.nodes.heartbeat(id, dto);
  }

  @Post('nodes/:id/metrics')
  async metrics(@Body() dto: MetricsPushDto) {
    await this.usage.ingest(dto.instanceId, dto);
    return { ok: true };
  }

  @Get('agent-releases/:id/binary')
  @Header('Content-Type', 'application/octet-stream')
  @Header('Cache-Control', 'no-store')
  async releaseBinary(@Param('id') id: string) {
    const release = await AgentReleaseModel.findById(id).select('data sha256 version');
    const data = release?.data as unknown as Buffer | undefined;
    if (!release || !data?.length) {
      throw new AppError('NOT_FOUND', 'Agent release not found', 404);
    }
    return rawResponse(new StreamableFile(data));
  }

  @Post('jobs/:jobId/ack')
  async ack(@Param('jobId') jobId: string) {
    await AgentJobModel.updateOne(
      { _id: jobId },
      { $set: { status: AgentJobStatus.ACKED, ackedAt: new Date() } },
    );
    return { ok: true };
  }

  @Post('jobs/:jobId/complete')
  async complete(@Param('jobId') jobId: string, @Body() body: Record<string, unknown>) {
    await AgentJobModel.updateOne(
      { _id: jobId },
      { $set: { status: AgentJobStatus.COMPLETED, completedAt: new Date(), payload: body as object } },
    );
    return { ok: true };
  }

  @Post('jobs/:jobId/fail')
  async fail(@Param('jobId') jobId: string, @Body() body: { error?: string }) {
    await AgentJobModel.updateOne(
      { _id: jobId },
      { $set: { status: AgentJobStatus.FAILED, error: body.error } },
    );
    return { ok: true };
  }

  @Get('nodes/:id/security-mode')
  securityMode(@Param('id') nodeId: string) {
    return { nodeId, quarantineMode: this.nodes.quarantineMode };
  }

  @Post('nodes/:id/breakouts')
  async breakouts(
    @Param('id') id: string,
    @Body() body: { breakouts?: Array<Record<string, unknown>>; [key: string]: unknown },
  ) {
    let items: Array<Record<string, unknown>>;
    if (Array.isArray(body?.breakouts)) {
      items = body.breakouts;
    } else if (body && (body.instanceId || body.dstIp || body.dstIP)) {
      items = [body];
    } else {
      items = [];
    }
    await this.nodes.ingestBreakouts(id, items);
    return { ok: true };
  }

  // ── Deplogram control-plane endpoints ───────────────────────────────────
  // These are called by Deplogram's NairaCloudControlPlaneClient over HMAC.

  @Get('v1/platform/health')
  async platformHealth() {
    const planCount = await PlanModel.countDocuments({ status: 'ACTIVE' });
    const instanceCount = await InstanceModel.countDocuments();
    return {
      ok: true,
      provisioningEnabled: true,
      plans: planCount,
      instances: instanceCount,
    };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/plans')
  async listPlatformPlans(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
  ) {
    const plans = await PlanModel.find({ status: 'ACTIVE' }).sort({ sortOrder: 1, createdAt: 1 }).lean() as LeanDoc[];
    return plans.map((p) => ({
      id: String(p._id),
      slug: p.slug,
      name: p.name,
      priceNgn: p.priceNgn,
      status: p.status,
      cpu: p.cpu,
      ramMb: p.ramMb,
      storageGb: p.storageGb,
      dedicated: p.dedicated,
    }));
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances')
  async createPlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateInstanceDto,
  ) {
    const plan = await PlanModel.findById(dto.planId).lean() as LeanDoc | null;
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);

    const instance = await InstanceModel.create({
      userId: workspaceId,
      organizationId,
      workspaceId,
      planId: dto.planId,
      image: dto.image,
      hostname: dto.hostname,
      authMethod: dto.authMethod ?? 'ssh-key',
      rootPasswordEnc: dto.rootPassword ? String(dto.rootPassword) : undefined,
      status: 'CREATING',
    } as any);

    return {
      instance: {
        id: String((instance as any)._id),
        hostname: instance.hostname,
        status: instance.status,
        region: instance.region,
        image: instance.image,
        plan: {
          cpu: plan.cpu,
          ramMb: plan.ramMb,
          storageGb: plan.storageGb,
        },
        cpu: plan.cpu,
        ramMb: plan.ramMb,
        storageGb: plan.storageGb,
      },
      credentials: dto.authMethod === 'password' && dto.rootPassword
        ? { username: 'root', password: dto.rootPassword }
        : undefined,
      billing: {
        principal: `dplg_${workspaceId}`,
        mode: plan.dedicated ? 'dedicated' : 'shared',
      },
    };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId')
  async getPlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ) {
    const instance = await InstanceModel.findById(instanceId).lean() as LeanDoc | null;
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    const plan = instance.planId ? await PlanModel.findById(instance.planId).lean() as LeanDoc | null : null;
    return {
      id: String(instance._id),
      hostname: instance.hostname,
      status: instance.status,
      region: instance.region,
      ip: instance.ip,
      image: instance.image,
      plan: plan
        ? { cpu: plan.cpu, ramMb: plan.ramMb, storageGb: plan.storageGb }
        : undefined,
      cpu: plan?.cpu,
      ramMb: plan?.ramMb,
      storageGb: plan?.storageGb,
    };
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/actions')
  async platformInstanceAction(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
    @Body() dto: InstanceActionDto,
  ) {
    const instance = await InstanceModel.findById(instanceId);
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);

    const statusMap: Record<string, string> = {
      start: 'BOOTING',
      stop: 'STOPPING',
      restart: 'RESTARTING',
    };
    instance.status = statusMap[dto.action];
    await instance.save();

    return { id: instanceId, action: dto.action, status: instance.status };
  }

  @Delete('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId')
  async deletePlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ) {
    const result = await InstanceModel.findByIdAndDelete(instanceId);
    if (!result) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    return { deleted: true, id: instanceId };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/usage')
  async reconcilePlatformUsage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
  ) {
    const instances = await InstanceModel.find({ workspaceId }).lean() as LeanDoc[];
    const running = instances.filter((i) => i.status === 'RUNNING').length;
    const total = instances.length;
    const estimatedMonthlyNgn = total * 5000;

    return {
      workspaceId,
      billingPrincipalId: `dplg_${workspaceId}`,
      period: {
        start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString(),
        asOf: new Date().toISOString(),
      },
      totals: { instances: total, running, samples: 0, estimatedMonthlyNgn },
      items: instances.map((i: LeanDoc) => ({
        instanceId: String(i._id),
        status: i.status,
        planId: i.planId,
        plan: i.planId,
        unitPriceNgn: 0,
        usage: {
          averageCpuPct: 0,
          peakRamMb: 0,
          peakDiskGb: 0,
          latestNetworkMb: 0,
          samples: 0,
        },
      })),
    };
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases')
  async submitPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Body() body: {
      deploymentId: string;
      instanceId: string;
      projectId: string;
      artifactBase64: string;
      sha256: string;
      buildCommand?: string | null;
      rootDirectory?: string | null;
      stripTopLevel?: boolean;
      env?: Record<string, string>;
      startCommand: string;
      port: number;
      healthPath?: string;
    },
  ) {
    const instance = await InstanceModel.findById(body.instanceId);
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);

    (instance as any).deplogramPendingReleaseId = body.deploymentId;
    (instance as any).deplogramActiveReleasePort = body.port;
    await instance.save();

    return {
      id: body.deploymentId,
      deploymentId: body.deploymentId,
      status: 'QUEUED',
      url: null,
      artifactSha256: body.sha256,
    };
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases/:releaseId/rollback')
  async rollbackPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('releaseId') releaseId: string,
    @Body() body: { deploymentId: string },
  ) {
    const instance = await InstanceModel.findOne({ deplogramPendingReleaseId: releaseId });
    if (instance) {
      (instance as any).deplogramActiveReleaseId = releaseId;
      (instance as any).deplogramPendingReleaseId = null;
      await instance.save();
    }
    return { id: releaseId, deploymentId: body.deploymentId, status: 'ROLLED_BACK', artifactSha256: null };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases/:releaseId')
  async getPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('releaseId') releaseId: string,
  ) {
    const instance = await InstanceModel.findOne({
      $or: [{ deplogramActiveReleaseId: releaseId }, { deplogramPendingReleaseId: releaseId }],
    }).lean() as LeanDoc | null;
    if (!instance) throw new AppError('NOT_FOUND', 'Release not found', 404);

    const isActive = instance.deplogramActiveReleaseId === releaseId;
    return {
      id: releaseId,
      deploymentId: instance.deplogramActiveReleaseId ?? releaseId,
      instanceId: String(instance._id),
      url: null,
      artifactSha256: null,
      status: isActive ? 'ACTIVE' : 'PENDING',
      isActive,
      error: null,
      events: [],
    };
  }
}
