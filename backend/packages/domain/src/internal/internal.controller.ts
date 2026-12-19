import type { Request } from 'express';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Req,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { AppError, Public, aes256GcmDecrypt, rawResponse, SkipCsrf } from '@nairacloud/common';
import { SkipThrottle } from '@nestjs/throttler';
import { createHash, randomBytes } from 'node:crypto';
import { AgentJobModel, AgentJobStatus, AgentReleaseModel } from '@nairacloud/mongoose';
import {
  effectiveNodeStatus,
  InstanceModel,
  isNodePlaceable,
  NodeModel,
  PlanModel,
  UsageMetricModel,
} from '@nairacloud/mongoose';
import { InstancesService } from '../instances/instances.service';
import { NodesService } from '../nodes/nodes.service';
import { UsageService } from '../usage/usage.service';
import { ReleaseDeploymentsService } from '../builds/release-deployments.service';
import type { SubmitReleaseInput } from '../builds/release-deployments.service';
import { AgentHmacGuard } from './agent-hmac.guard';
import { PlatformPartnerService } from './platform-partner.service';
import { injectRedis } from '../redis/redis.module';
import type Redis from 'ioredis';
import { Client } from 'ssh2';
import { workspaceUploadStorage, putWorkspaceUpload, guestSshEndpoint } from '../guest-cluster-storage';
import { ObjectStoreError } from '../cluster-object-store';

type LeanDoc = Record<string, unknown>;

// ── CodePad remote exec sessions (module-level, in-memory) ────────────────

interface ExecSession {
  id: string;
  instanceId: string;
  conn: Client;
  output: Array<{ n: number; at: string; level: string; source: string; text: string }>;
  n: number;
  done: boolean;
  exitCode: number | null;
  workspaceId: string;
  organizationId: string;
  stream?: import('ssh2').ClientChannel;
}

const execSessions = new Map<string, ExecSession>();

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
  @IsOptional() @IsNumber() networkOutBytes?: number;
  @IsOptional() @IsString() networkCounterId?: string;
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
  @IsOptional() @IsString() sshKeyId?: string;
  @IsOptional() env?: Record<string, string>;
  @IsOptional() managedServices?: string[];
}

class InstanceActionDto {
  @IsString() action!: 'start' | 'stop' | 'restart';
}

class ExecStartDto {
  @IsString() command!: string;
}

@ApiExcludeController()
@Public()
@SkipCsrf()
// Machine-to-machine control-plane traffic is authenticated with HMAC +
// replay protection. The global 60 req/min per-IP throttle is meant for end
// users; sharing it with internal calls made dashboards reconcile enough
// deployments to exhaust it (HTTP 429), leaving deployments stuck mid-release.
@SkipThrottle()
@UseGuards(AgentHmacGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly nodes: NodesService,
    private readonly usage: UsageService,
    private readonly releases: ReleaseDeploymentsService,
    @injectRedis() private readonly redis: Redis,
    private readonly instances: InstancesService,
    private readonly config: ConfigService,
    private readonly platformPartner: PlatformPartnerService,
  ) {}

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
    const [planCount, instanceCount, nodes] = await Promise.all([
      PlanModel.countDocuments({ status: 'ACTIVE' }),
      InstanceModel.countDocuments(),
      NodeModel.find({})
        .select({ status: 1, lastHeartbeatAt: 1 })
        .lean() as Promise<Array<{ status?: string; lastHeartbeatAt?: Date }>>,
    ]);
    const onlineNodes = nodes.filter((node) => isNodePlaceable(node)).length;
    return {
      ok: true,
      provisioningEnabled: this.platformProvisioningEnabled(),
      plans: planCount,
      instances: instanceCount,
      onlineNodes,
      computeAvailable: onlineNodes > 0,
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
      buildArtifactStorageGb: p.buildArtifactStorageGb ?? 0,
      objectStorageGb: p.objectStorageGb ?? 0,
      dedicated: p.dedicated,
    }));
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances')
  async createPlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateInstanceDto,
  ) {
    this.workspaceInstanceScope(workspaceId, organizationId);
    if (!this.platformProvisioningEnabled()) {
      throw new AppError('PLATFORM_PROVISIONING_DISABLED', 'Platform provisioning is disabled.', 503);
    }
    const partnerId = await this.ensurePlatformPartner();
    const authMethod = dto.authMethod ?? 'password';
    const rootPassword = authMethod === 'password'
      ? (dto.rootPassword && dto.rootPassword.length >= 8 ? dto.rootPassword : randomBytes(24).toString('base64url') + 'A1!')
      : undefined;
    const result = await this.instances.create(
      workspaceId, partnerId, { ...dto, authMethod, rootPassword }, workspaceId, 'partner_token',
    );
    return {
      ...result,
      credentials: rootPassword ? { username: 'root', password: rootPassword } : undefined,
      billing: { principal: partnerId, mode: 'partner-wholesale' },
    };
  }

  private platformProvisioningEnabled() {
    return String(this.config.get('DEPLOGRAM_PLATFORM_PROVISIONING_ENABLED')).toLowerCase() === 'true'
      && Boolean(this.config.get<string>('DEPLOGRAM_PARTNER_PROGRAM_ID')?.trim());
  }

  private async ensurePlatformPartner(): Promise<string> {
    const partnerId = await this.platformPartner.ensureConfigured();
    if (!partnerId) {
      throw new AppError(
        'PARTNER_PROGRAM_NOT_CONFIGURED',
        'Configured Deplogram platform partner program is unavailable.',
        503,
      );
    }
    return partnerId;
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances')
  async listPlatformInstances(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 100,
  ) {
    const skip = (Math.max(page, 1) - 1) * Math.max(limit, 1);
    const instances = await InstanceModel.find(this.workspaceInstanceScope(workspaceId, organizationId)).skip(skip).limit(limit).lean() as LeanDoc[];
    const nodeIds = [...new Set(instances.map((i) => i.nodeId).filter(Boolean).map(String))];
    const nodes = nodeIds.length
      ? await NodeModel.find({ _id: { $in: nodeIds } })
        .select({ ip: 1, ipv6: 1, status: 1, lastHeartbeatAt: 1 })
        .lean() as Array<{ _id: string; ip?: string; ipv6?: string; status?: string; lastHeartbeatAt?: Date }>
      : [];
    const nodeById = new Map(nodes.map((node) => [String(node._id), node]));
    const planIds = [...new Set(instances.map((i) => i.planId).filter(Boolean).map(String))];
    const plans = planIds.length
      ? await PlanModel.find({ _id: { $in: planIds } }).lean() as LeanDoc[]
      : [];
    const planById = new Map(plans.map((plan) => [String(plan._id), plan]));
    return {
      items: instances.map((i) => {
        const node = i.nodeId ? nodeById.get(String(i.nodeId)) : undefined;
        const plan = i.planId ? planById.get(String(i.planId)) : undefined;
        return {
          id: String(i._id),
          hostname: i.hostname,
          status: i.status,
          region: i.region ?? null,
          ip: i.ip ?? null,
          image: i.image ?? null,
          // Deplogram needs the host's health to avoid submitting to a cluster
          // whose node is unreachable. The container can still report RUNNING
          // long after its node has gone offline.
          nodeStatus: node ? effectiveNodeStatus(node) : null,
          nodeIp: node?.ip ?? null,
          nodeIpv6: node?.ipv6 ?? null,
          plan: plan
            ? { cpu: plan.cpu, ramMb: plan.ramMb, storageGb: plan.storageGb }
            : i.planId ? { cpu: 0, ramMb: 0, storageGb: 0 } : undefined,
          cpu: plan?.cpu ?? 0,
          ramMb: plan?.ramMb ?? 0,
          storageGb: plan?.storageGb ?? 0,
        };
      }),
    };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId')
  async getPlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ) {
    const instance = await InstanceModel.findOne({ ...this.workspaceInstanceScope(workspaceId, organizationId), _id: instanceId }).lean() as LeanDoc | null;
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    const plan = instance.planId ? await PlanModel.findById(instance.planId).lean() as LeanDoc | null : null;
    // The instance IP is the guest's private container address. Platform DNS
    // must point at the node's public address, so expose it explicitly.
    const node = instance.nodeId
      ? await NodeModel.findById(instance.nodeId).select({ ip: 1, ipv6: 1, status: 1, lastHeartbeatAt: 1 }).lean() as { ip?: string; ipv6?: string; status?: string; lastHeartbeatAt?: Date } | null
      : null;
    return {
      id: String(instance._id),
      hostname: instance.hostname,
      status: instance.status,
      region: instance.region,
      ip: instance.ip,
      nodeStatus: node ? effectiveNodeStatus(node) : null,
      nodeIp: node?.ip ?? null,
      nodeIpv6: node?.ipv6 ?? null,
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
    const instance = await InstanceModel.findOne({ ...this.workspaceInstanceScope(workspaceId, organizationId), _id: instanceId });
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);

    switch (dto.action) {
      case 'start': return this.instances.start(instance.userId, instanceId);
      case 'stop': return this.instances.stop(instance.userId, instanceId);
      case 'restart': return this.instances.restart(instance.userId, instanceId);
      default: throw new AppError('INVALID_ACTION', 'Unsupported instance action.', 400);
    }
  }

  @Delete('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId')
  async deletePlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
  ) {
    const instance = await InstanceModel.findOne({ ...this.workspaceInstanceScope(workspaceId, organizationId), _id: instanceId });
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    if (await this.releases.hasStoredArtifacts(instanceId)) {
      throw new AppError('CLUSTER_FILES_RETAINED', 'This cluster has retained release artifacts.', 409);
    }
    return this.instances.remove(instance.userId, instanceId);
  }

  // ── CodePad remote exec endpoints ─────────────────────────────────────────

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/exec')
  async execInstanceStart(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
    @Body() body: ExecStartDto,
  ): Promise<{ sessionId: string }> {
    const instance = await InstanceModel.findOne({
      ...this.workspaceInstanceScope(workspaceId, organizationId),
      _id: instanceId,
    });
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);

    const status = String(instance.status ?? '').toUpperCase();
    if (status !== 'RUNNING' && status !== 'ACTIVE') {
      throw new AppError('INSTANCE_NOT_READY', 'Instance is not running', 409);
    }

    // Resolve the SSH target the same way deployments do: connect via the node
    // host that maps the container's SSH port, not the container's internal IP.
    const node = instance.nodeId ? await NodeModel.findById(instance.nodeId) : null;
    if (instance.nodeId && !node) throw new AppError('CLUSTER_UNAVAILABLE', 'The workspace cluster node is unavailable.', 409);
    const { host, port: sshPort } = guestSshEndpoint(instance, node);

    const encKey = process.env.ONBOARD_ENC_KEY ?? '';
    const rootPassword = instance.rootPasswordEnc && encKey
      ? aes256GcmDecrypt(instance.rootPasswordEnc, encKey)
      : null;
    if (!rootPassword) throw new AppError('NO_SSH_CREDENTIALS', 'Instance has no SSH credentials', 409);

    const sessionId = `exec_${randomBytes(16).toString('hex')}`;
    const conn = new Client();
    const session: ExecSession = { id: sessionId, workspaceId, organizationId, instanceId, conn, output: [], n: 0, done: false, exitCode: null };

    conn.on('ready', () => {
      conn.exec(`sh -c ${JSON.stringify(body.command)}`, { pty: true }, (err, stream) => {
        if (err) {
          session.done = true;
          session.exitCode = 1;
          return;
        }
        session.stream = stream;
        stream.on('data', (chunk: Buffer) => {
          const text = chunk.toString('utf8');
          const lines = text.split('\n');
          for (const line of lines) {
            if (line === '') continue;
            session.n += 1;
            session.output.push({ n: session.n, at: new Date().toISOString(), level: 'info', source: 'exec', text: line });
          }
          this.redis.setex(`exec:out:${sessionId}`, 3600, JSON.stringify(session.output)).catch(() => undefined);
        });
        stream.on('close', () => { session.done = true; });
        stream.on('exit', (code: number | null) => { session.exitCode = code ?? null; session.done = true; });
      });
    });

    conn.on('error', () => { session.done = true; session.exitCode = 1; });

    try {
      await new Promise<void>((resolve, reject) => {
        conn.connect({
          host,
          port: sshPort,
          username: 'root',
          password: rootPassword,
          tryKeyboard: true,
          readyTimeout: 15_000,
          keepaliveInterval: 15_000,
        });
        conn.once('ready', resolve);
        conn.once('error', (err: Error) => reject(err));
        setTimeout(() => reject(new Error('SSH connect timeout')), 15_000);
      });
    } catch (err: any) {
      try { conn.end(); } catch { /* ignore */ }
      throw new AppError('SSH_CONNECT_FAILED', `Cannot connect to instance: ${err?.message ?? 'unknown error'}`, 502);
    }

    execSessions.set(sessionId, session);
    return { sessionId };
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/exec/:sessionId/input')
  async execInstanceInput(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('sessionId') sessionId: string,
    @Body() body: { input?: string },
  ) {
    const session = execSessions.get(sessionId);
    if (!session || session.workspaceId !== workspaceId || session.organizationId !== organizationId) {
      throw new AppError('NOT_FOUND', 'Exec session not found', 404);
    }
    if (session.done) throw new AppError('SESSION_ENDED', 'Exec session has ended', 409);

    if (!session.stream) throw new AppError('SESSION_STARTING', 'Exec session is still starting.', 409);
    session.stream.write(body?.input ?? '');
    return { ok: true };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/exec/:sessionId/logs')
  async execInstanceLogs(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('sessionId') sessionId: string,
    @Query('after') after?: string,
  ) {
    const session = execSessions.get(sessionId);
    if (!session || session.workspaceId !== workspaceId || session.organizationId !== organizationId) {
      throw new AppError('NOT_FOUND', 'Exec session not found', 404);
    }

    const afterN = Number(after ?? 0);
    const lines = session.output.filter((l) => l.n > afterN);
    return { lines, done: session.done, exitCode: session.exitCode };
  }

  @Delete('v1/platform/workspaces/:workspaceId/organizations/:organizationId/exec/:sessionId')
  async execInstanceKill(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('sessionId') sessionId: string,
  ) {
    const session = execSessions.get(sessionId);
    if (!session || session.workspaceId !== workspaceId || session.organizationId !== organizationId) {
      throw new AppError('NOT_FOUND', 'Exec session not found', 404);
    }

    try { session.conn.end(); } catch { /* ignore */ }
    session.done = true;
    session.exitCode = 143;
    execSessions.delete(sessionId);
    return { killed: true };
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/release')
  async releasePlatformInstance(
    @Param('workspaceId') workspaceId: string,
    @Param('instanceId') instanceId: string,
  ) {
    await this.ensurePlatformPartner();
    return this.releases.releaseInstanceForWorkspace(workspaceId, instanceId);
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/telemetry/usage')
  async platformTelemetryUsage(
    @Param('workspaceId') workspaceId: string,
  ) {
    const instances = (await InstanceModel.find({
      workspaceId,
      deletedAt: null,
      status: { $ne: 'DELETED' },
    }).lean()) as LeanDoc[];
    const ids = instances.map((i) => String(i._id));
    const since = new Date(Date.now() - 24 * 3600 * 1000);

    // Aggregate the real node-agent samples Deplogram is allowed to see. Never
    // synthesise numbers: an instance with no samples reports zeros and a
    // sample count of zero so the caller can label it "unavailable".
    const rows = ids.length
      ? await UsageMetricModel.aggregate([
          { $match: { instanceId: { $in: ids }, timestamp: { $gte: since } } },
          { $sort: { timestamp: 1 } },
          {
            $group: {
              _id: '$instanceId',
              averageCpuPct: { $avg: '$cpuPct' },
              peakRamMb: { $max: '$ramMb' },
              peakDiskGb: { $max: '$diskGb' },
              latestNetworkMb: { $last: '$networkMb' },
              samples: { $sum: 1 },
            },
          },
        ])
      : [];
    const byId = new Map<string, any>(rows.map((row: any) => [String(row._id), row]));

    const planIds = [...new Set(instances.map((i) => i.planId).filter(Boolean))];
    const plans = planIds.length
      ? ((await PlanModel.find({ _id: { $in: planIds } }).lean()) as LeanDoc[])
      : [];
    const planById = new Map<string, LeanDoc>(plans.map((p) => [String(p._id), p]));

    const round2 = (value: unknown) =>
      Math.round((typeof value === 'number' && Number.isFinite(value) ? value : 0) * 100) / 100;
    const round3 = (value: unknown) =>
      Math.round((typeof value === 'number' && Number.isFinite(value) ? value : 0) * 1000) / 1000;

    const items = instances.map((instance) => {
      const row = byId.get(String(instance._id));
      const plan = planById.get(String(instance.planId));
      return {
        instanceId: String(instance._id),
        status: instance.status,
        planId: instance.planId ?? null,
        plan: (plan?.name as string | undefined) ?? '',
        unitPriceNgn: (plan?.priceNgn as number | undefined) ?? 0,
        usage: {
          averageCpuPct: round2(row?.averageCpuPct),
          peakRamMb: round2(row?.peakRamMb),
          peakDiskGb: round3(row?.peakDiskGb),
          latestNetworkMb: round2(row?.latestNetworkMb),
          samples: (row?.samples as number | undefined) ?? 0,
        },
      };
    });

    return {
      workspaceId,
      billingPrincipalId: `dplg_${workspaceId}`,
      period: { start: since.toISOString(), asOf: new Date().toISOString() },
      totals: {
        instances: items.length,
        running: items.filter((item) => item.status === 'RUNNING').length,
        samples: items.reduce((total, item) => total + item.usage.samples, 0),
        estimatedMonthlyNgn: items.reduce((total, item) => total + item.unitPriceNgn, 0),
      },
      items,
    };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/telemetry/usage/series')
  async platformTelemetrySeries(
    @Param('workspaceId') workspaceId: string,
    @Query('range') range?: string,
  ) {
    const mapped: 'realtime' | '24h' | '7d' | '30d' =
      range === '1h' || range === 'realtime'
        ? 'realtime'
        : range === '7d'
          ? '7d'
          : range === '30d'
            ? '30d'
            : '24h';
    return this.usage.series('', mapped, workspaceId);
  }

  // Kept as an alias for older control-plane builds.
  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/usage')
  async reconcilePlatformUsage(
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.platformTelemetryUsage(workspaceId);
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases')
  async submitPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Body() body: SubmitReleaseInput,
  ) {
    await this.ensurePlatformPartner();
    return this.releases.submitForWorkspace(workspaceId, body);
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases/:releaseId/rollback')
  async rollbackPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('releaseId') releaseId: string,
    @Body() body: { deploymentId: string },
  ) {
    await this.ensurePlatformPartner();
    return this.releases.rollbackForWorkspace(workspaceId, releaseId, body.deploymentId);
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases/:releaseId')
  async getPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('releaseId') releaseId: string,
    @Query('includeLogs') includeLogs?: string,
  ) {
    return this.releases.getForWorkspace(workspaceId, releaseId, { includeLogs: includeLogs !== 'false' });
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/storage/artifacts')
  async getPlatformArtifactStorage(@Param('workspaceId') workspaceId: string) {
    return { bytes: await this.releases.storedArtifactBytesForWorkspace(workspaceId) };
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/storage/uploads/:key')
  async uploadClusterStorage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
    @Param('key') key: string,
    @Headers('x-nairacloud-service-id') serviceId: string,
    @Req() request: Request,
  ) {
    const store = await this.uploadStore(workspaceId, organizationId, instanceId, key, serviceId);
    return putWorkspaceUpload(store, key, request.body);
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/storage/uploads/:key')
  async downloadClusterStorage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
    @Param('key') key: string,
    @Headers('x-nairacloud-service-id') serviceId: string,
  ) {
    const store = await this.uploadStore(workspaceId, organizationId, instanceId, key, serviceId);
    try {
      return rawResponse(new StreamableFile(await store.get(key)));
    } catch (error) {
      if (error instanceof ObjectStoreError && error.status === 404) {
        throw new AppError('MISSING_UPLOAD', 'Upload not found.', 404);
      }
      throw error;
    }
  }

  @Delete('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/storage/uploads/:key')
  async deleteClusterStorage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
    @Param('key') key: string,
    @Headers('x-nairacloud-service-id') serviceId: string,
  ) {
    const store = await this.uploadStore(workspaceId, organizationId, instanceId, key, serviceId);
    await store.delete(key);
    return { deleted: true };
  }

  private async uploadStore(workspaceId: string, organizationId: string, instanceId: string, key: string, serviceId: string) {
    if (!serviceId) throw new AppError('DEPLOGRAM_AUTH', 'Platform endpoints require service authentication', 401);
    return workspaceUploadStorage(this.workspaceInstanceScope(workspaceId, organizationId), workspaceId, instanceId, key);
  }

  private workspaceInstanceScope(workspaceId: string, organizationId: string) {
    const expected = `dplg_${createHash('sha256').update(workspaceId).digest('hex').slice(0, 40)}`;
    if (organizationId !== expected) throw new AppError('INVALID_SCOPE', 'Invalid workspace scope.', 403);
    return { deletedAt: null, $or: [{ workspaceId }, { userId: workspaceId }] };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/telemetry/egress')
  async getPlatformEgress(@Param('workspaceId') workspaceId: string) {
    return this.usage.workspaceEgress({ $or: [{ workspaceId }, { userId: workspaceId }] });
  }
}
