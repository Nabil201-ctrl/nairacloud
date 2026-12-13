import {
  Body,
  Controller,
  Delete,
  Get,
  Head,
  Header,
  Param,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { AppError, Public, aes256GcmDecrypt, aes256GcmEncrypt, rawResponse, SkipCsrf } from '@nairacloud/common';
import { randomBytes } from 'node:crypto';
import { AgentJobModel, AgentJobStatus, AgentReleaseModel } from '@nairacloud/mongoose';
import { InstanceModel, NodeModel, PlanModel, UsageMetricModel } from '@nairacloud/mongoose';
import { NodesService } from '../nodes/nodes.service';
import { UsageService } from '../usage/usage.service';
import { ReleaseDeploymentsService } from '../builds/release-deployments.service';
import type { SubmitReleaseInput } from '../builds/release-deployments.service';
import { AgentHmacGuard } from './agent-hmac.guard';
import { injectRedis } from '../redis/redis.module';
import type Redis from 'ioredis';
import { Client } from 'ssh2';
import { ClusterObjectStore, type ClusterSshInfo } from '../cluster-object-store';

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
  @IsOptional() env?: Record<string, string>;
  @IsOptional() managedServices?: string[];
}

class InstanceActionDto {
  @IsString() action!: 'start' | 'stop' | 'restart';
}

@ApiExcludeController()
@Public()
class ExecStartDto {
  @IsString() command!: string;
}

@SkipCsrf()
@UseGuards(AgentHmacGuard)
@Controller('internal')
export class InternalController {
  constructor(
    private readonly nodes: NodesService,
    private readonly usage: UsageService,
    private readonly releases: ReleaseDeploymentsService,
    @injectRedis() private readonly redis: Redis,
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
    const plan = await PlanModel.findById(dto.planId).lean() as LeanDoc | null;
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);

    let hostname = (dto.hostname ?? '').trim().toLowerCase();
    if (hostname) {
      if (!/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(hostname)) {
        throw new AppError('BAD_REQUEST', 'Invalid instance hostname', 400);
      }
      const clash = await InstanceModel.findOne({ hostname, deletedAt: null }).select({ _id: 1 }).lean();
      if (clash) throw new AppError('CONFLICT', 'Hostname is already in use', 409);
    } else {
      for (let attempt = 0; attempt < 8 && !hostname; attempt += 1) {
        const candidate = `vm-${randomBytes(4).toString('hex')}`;
        const clash = await InstanceModel.findOne({ hostname: candidate, deletedAt: null }).select({ _id: 1 }).lean();
        if (!clash) hostname = candidate;
      }
      if (!hostname) throw new AppError('CONFLICT', 'Could not allocate an instance hostname', 500);
    }

    const rootPassword =
      (dto.authMethod ?? 'ssh-key') === 'password'
        ? dto.rootPassword || randomBytes(24).toString('base64url') + 'A1!'
        : undefined;
    const encKey = process.env.ONBOARD_ENC_KEY || '';

    const instance = await InstanceModel.create({
      userId: workspaceId,
      organizationId,
      workspaceId,
      planId: dto.planId,
      image: dto.image,
      hostname,
      authMethod: dto.authMethod ?? 'ssh-key',
      rootPasswordEnc: rootPassword && encKey ? aes256GcmEncrypt(rootPassword, encKey) : undefined,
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
      credentials: dto.authMethod === 'password' && rootPassword
        ? { username: 'root', password: rootPassword }
        : undefined,
      billing: {
        principal: `dplg_${workspaceId}`,
        mode: plan.dedicated ? 'dedicated' : 'shared',
      },
    };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances')
  async listPlatformInstances(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 100,
  ) {
    const skip = (Math.max(page, 1) - 1) * Math.max(limit, 1);
    const instances = await InstanceModel.find({ workspaceId }).skip(skip).limit(limit).lean() as LeanDoc[];
    return {
      items: instances.map((i) => ({
        id: String(i._id),
        hostname: i.hostname,
        status: i.status,
        region: i.region ?? null,
        ip: i.ip ?? null,
        image: i.image ?? null,
        plan: i.planId ? { cpu: 0, ramMb: 0, storageGb: 0 } : undefined,
        cpu: 0,
        ramMb: 0,
        storageGb: 0,
      })),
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
    // The instance IP is the guest's private container address. Platform DNS
    // must point at the node's public address, so expose it explicitly.
    const node = instance.nodeId
      ? await NodeModel.findById(instance.nodeId).select({ ip: 1, ipv6: 1 }).lean() as LeanDoc | null
      : null;
    return {
      id: String(instance._id),
      hostname: instance.hostname,
      status: instance.status,
      region: instance.region,
      ip: instance.ip,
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

  // ── CodePad remote exec endpoints ─────────────────────────────────────────

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/instances/:instanceId/exec')
  async execInstanceStart(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('instanceId') instanceId: string,
    @Body() body: ExecStartDto,
  ): Promise<{ sessionId: string }> {
    const instance = await InstanceModel.findById(instanceId);
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);

    const status = String(instance.status ?? '').toUpperCase();
    if (status !== 'RUNNING' && status !== 'ACTIVE') {
      throw new AppError('INSTANCE_NOT_READY', 'Instance is not running', 409);
    }

    // Resolve the SSH target the same way deployments do: connect via the node
    // host that maps the container's SSH port, not the container's internal IP.
    const node = instance.nodeId ? await NodeModel.findById(instance.nodeId) : null;
    const host = node?.ip ?? instance.ip ?? null;
    const sshPort = instance.sshPort ?? node?.sshPort ?? 22;
    if (!host) throw new AppError('NO_SSH_ADDRESS', 'Instance has no SSH address', 409);
    if (!sshPort) throw new AppError('NO_SSH_PORT', 'Instance has no SSH port', 409);

    const encKey = process.env.ONBOARD_ENC_KEY ?? '';
    const rootPassword = instance.rootPasswordEnc && encKey
      ? aes256GcmDecrypt(instance.rootPasswordEnc, encKey)
      : null;
    if (!rootPassword) throw new AppError('NO_SSH_CREDENTIALS', 'Instance has no SSH credentials', 409);

    const sessionId = `exec_${randomBytes(16).toString('hex')}`;
    const conn = new Client();
    const output: Array<{ n: number; at: string; level: string; source: string; text: string }> = [];
    let n = 0;
    let done = false;
    let exitCode: number | null = null;
    let shellStream: any = null;

    conn.on('ready', () => {
      conn.exec(`sh -c ${JSON.stringify(body.command)}`, { pty: true }, (err, stream) => {
        if (err) {
          done = true;
          exitCode = 1;
          return;
        }
        shellStream = stream;
        stream.on('data', (chunk: Buffer) => {
          const text = chunk.toString('utf8');
          const lines = text.split('\n');
          for (const line of lines) {
            if (line === '') continue;
            n += 1;
            output.push({ n, at: new Date().toISOString(), level: 'info', source: 'exec', text: line });
          }
          this.redis.setex(`exec:out:${sessionId}`, 3600, JSON.stringify(output)).catch(() => undefined);
        });
        stream.on('close', () => { done = true; });
        stream.on('exit', (code: number | null) => { exitCode = code ?? null; done = true; });
      });
    });

    conn.on('error', () => { done = true; exitCode = 1; });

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

    execSessions.set(sessionId, { id: sessionId, instanceId, conn, output, n, done, exitCode });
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
    if (!session) throw new AppError('NOT_FOUND', 'Exec session not found', 404);
    if (session.done) throw new AppError('SESSION_ENDED', 'Exec session has ended', 409);

    const input = body?.input ?? '';
    try {
      if (session.conn && !session.done) {
        session.conn.shell((_err: any, stream: any) => {
          if (stream) stream.write(input);
        });
      }
    } catch {
      /* ignore write errors */
    }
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
    if (!session) throw new AppError('NOT_FOUND', 'Exec session not found', 404);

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
    if (!session) throw new AppError('NOT_FOUND', 'Exec session not found', 404);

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
    return this.releases.submitForWorkspace(workspaceId, body);
  }

  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases/:releaseId/rollback')
  async rollbackPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('releaseId') releaseId: string,
    @Body() body: { deploymentId: string },
  ) {
    return this.releases.rollbackForWorkspace(workspaceId, releaseId, body.deploymentId);
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/releases/:releaseId')
  async getPlatformRelease(
    @Param('workspaceId') workspaceId: string,
    @Param('releaseId') releaseId: string,
  ) {
    return this.releases.getForWorkspace(workspaceId, releaseId);
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/storage/artifacts')
  async getPlatformArtifactStorage(@Param('workspaceId') workspaceId: string) {
    return { bytes: await this.releases.storedArtifactBytesForWorkspace(workspaceId) };
  }

  // ── Cluster-local storage uploads (stored on the user's cluster, not central S3) ──
  @Post('v1/platform/workspaces/:workspaceId/organizations/:organizationId/storage/uploads/{*key}')
  async uploadClusterStorage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('key') key: string,
    @Body() body: any,
  ) {
    const ssh = await this.clusterSshForWorkspace(workspaceId);
    const store = new ClusterObjectStore('CLUSTER_UPLOAD_BUCKET', ssh);
    const payload = typeof body === 'string' ? Buffer.from(body) : Buffer.from(JSON.stringify(body));
    await store.put(key, payload);
    const stored = await store.head(key);
    if (!stored) throw new AppError('STORE_FAILED', 'Could not confirm stored upload', 502);
    return { stored: true, bytes: stored.size };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/storage/uploads/{*key}')
  async downloadClusterStorage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('key') key: string,
  ) {
    const ssh = await this.clusterSshForWorkspace(workspaceId);
    const store = new ClusterObjectStore('CLUSTER_UPLOAD_BUCKET', ssh);
    return store.get(key);
  }

  @Head('v1/platform/workspaces/:workspaceId/organizations/:organizationId/storage/uploads/{*key}')
  async headClusterStorage(
    @Param('workspaceId') workspaceId: string,
    @Param('organizationId') organizationId: string,
    @Param('key') key: string,
  ) {
    const ssh = await this.clusterSshForWorkspace(workspaceId);
    const store = new ClusterObjectStore('CLUSTER_UPLOAD_BUCKET', ssh);
    return store.head(key);
  }

  private async clusterSshForWorkspace(workspaceId: string): Promise<ClusterSshInfo> {
    const instance = await InstanceModel.findOne({ workspaceId, deletedAt: null }).lean();
    if (!instance) throw new AppError('NO_INSTANCE', 'No instance found for workspace', 404);
    const nodeId = (instance as any).nodeId;
    let host = (instance as any).ip;
    let sshPort = (instance as any).sshPort ?? 22;
    if (nodeId) {
      const node = await NodeModel.findById(nodeId).lean();
      if (node) {
        host = (node as any).ip ?? host;
        sshPort = (node as any).sshPort ?? sshPort;
      }
    }
    const encKey = process.env.ONBOARD_ENC_KEY ?? '';
    const rootPasswordEnc = (instance as any).rootPasswordEnc;
    const password = rootPasswordEnc && encKey ? aes256GcmDecrypt(rootPasswordEnc, encKey) : undefined;
    if (!host || !password) {
      throw new AppError('NO_SSH_CREDENTIALS', 'Instance has no SSH credentials', 409);
    }
    return { host, port: sshPort, username: 'root', password };
  }

  @Get('v1/platform/workspaces/:workspaceId/organizations/:organizationId/telemetry/egress')
  async getPlatformEgress(@Param('workspaceId') workspaceId: string) {
    return this.usage.workspaceEgress({ $or: [{ workspaceId }, { userId: workspaceId }] });
  }
}
