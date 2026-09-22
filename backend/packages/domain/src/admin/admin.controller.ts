import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString } from 'class-validator';
import {
  AppError,
  Audit,
  CurrentUser,
  PaginationQueryDto,
  Roles,
  paginationMeta,
  type AuthenticatedUser,
} from '@nairacloud/common';
import { PlanStatus, PrismaService, UserStatus } from '@nairacloud/prisma';
import { REDIS_KEYS, STATUS_CACHE_TTL_SECONDS } from '@nairacloud/common';
import { NodesService } from '../nodes/nodes.service';
import { NodeOnboardingService } from '../nodes/onboarding/node-onboarding.service';
import { OnboardNodeDto } from '../nodes/onboarding/onboard-node.dto';
import { ProbeNodeDto } from '../nodes/onboarding/probe-node.dto';
import { InstancesService } from '../instances/instances.service';
import { PlansService } from '../plans/plans.service';
import { BillingService } from '../billing/billing.service';
import { WalletService } from '../billing/wallet.service';
import { StatusPageService } from '../status-page/status-page.service';
import { AbuseService } from '../abuse/abuse.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { SettingsService } from '../settings/settings.service';
import { AdapterRegistry } from '@nairacloud/provider-adapter';
import { SchedulerService } from '../scheduler/scheduler.service';
import { ProvisioningService } from '../provisioning/provisioning.service';
import { injectRedis } from '../redis/redis.module';
import type Redis from 'ioredis';

class MoveDto {
  @IsString()
  targetNodeId!: string;
}

class IncidentDto {
  @IsString() title!: string;
  @IsString() component!: string;
  @IsString() status!: string;
  @IsOptional() @IsString() message?: string;
}

class PlanPatchDto {
  @IsOptional() cpu?: number;
  @IsOptional() ramMb?: number;
  @IsOptional() storageGb?: number;
  @IsOptional() priceNgn?: number;
  @IsOptional() status?: PlanStatus;
  @IsOptional() @IsString() description?: string;
}

class PlanCreateDto {
  @IsString() name!: string;
  @IsOptional() @IsString() slug?: string;
  @IsOptional() @IsString() description?: string;
  @IsNumber() cpu!: number;
  @IsNumber() ramMb!: number;
  @IsNumber() storageGb!: number;
  @IsNumber() priceNgn!: number;
  @IsOptional() status?: PlanStatus;
}

@ApiTags('Admin')
@ApiCookieAuth('access-cookie')
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    @injectRedis() private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly nodes: NodesService,
    private readonly nodeOnboarding: NodeOnboardingService,
    private readonly instances: InstancesService,
    private readonly plans: PlansService,
    private readonly billing: BillingService,
    private readonly wallet: WalletService,
    private readonly status: StatusPageService,
    private readonly abuse: AbuseService,
    private readonly audit: AuditLogService,
    private readonly settings: SettingsService,
    private readonly adapters: AdapterRegistry,
    private readonly scheduler: SchedulerService,
    private readonly provisioning: ProvisioningService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Control-plane snapshot for the admin home' })
  async overview() {
    const cached = await this.redis.get(REDIS_KEYS.adminOverview);
    if (cached) return JSON.parse(cached);

    const [users, instances, running, nodes, payments24h] = await Promise.all([
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.instance.count({ where: { deletedAt: null, status: { not: 'DELETED' } } }),
      this.prisma.instance.count({ where: { status: 'RUNNING' } }),
      this.prisma.node.findMany(),
      this.prisma.payment.aggregate({
        where: {
          status: 'SUCCESS',
          createdAt: { gte: new Date(Date.now() - 86400_000) },
        },
        _sum: { amountNgn: true },
        _count: true,
      }),
    ]);
    const payload = {
      users,
      instances,
      running,
      nodes: nodes.map((n) => ({
        id: n.id,
        name: n.name,
        status: n.status,
        allocatedRamMb: n.allocatedRamMb,
        totalRamMb: n.totalRamMb,
        usedRamMb: (n.lastHeartbeatMeta as { usedRamMb?: number } | null)?.usedRamMb ?? null,
      })),
      revenue24hNgn: payments24h._sum.amountNgn ?? 0,
      payments24h: payments24h._count,
    };
    await this.redis.set(
      REDIS_KEYS.adminOverview,
      JSON.stringify(payload),
      'EX',
      STATUS_CACHE_TTL_SECONDS,
    );
    return payload;
  }

  @Get('nodes')
  listNodes() {
    return this.nodes.list();
  }

  @Post('nodes/onboard')
  @Audit({ action: 'node.onboard', resource: 'Node' })
  @ApiOperation({
    summary:
      'Onboard a raw VPS. SSHes in, installs Docker + the node agent, builds the bootstrap images, and puts the node online for sales.',
  })
  onboard(@Body() dto: OnboardNodeDto) {
    return this.nodeOnboarding.onboard(dto);
  }

  @Post('nodes/probe')
  @ApiOperation({
    summary:
      'Connect to a server by IP + SSH, detect CPU/RAM/storage/OS/arch + ping, and return the best sell plan / use case before onboarding.',
  })
  probe(@Body() dto: ProbeNodeDto) {
    return this.nodeOnboarding.probe(dto);
  }

  @Get('nodes/:id')
  node(@Param('id') id: string) {
    return this.nodes.get(id);
  }

  @Post('nodes/:id/drain')
  @Audit({ action: 'node.drain', resource: 'Node' })
  drain(@Param('id') id: string) {
    return this.nodes.drain(id);
  }

  @Post('nodes/:id/maintenance')
  @Audit({ action: 'node.maintenance', resource: 'Node' })
  maintenance(@Param('id') id: string) {
    return this.nodes.maintenance(id);
  }

  @Post('nodes/:id/restart-agent')
  @Audit({ action: 'node.restart_agent', resource: 'Node' })
  async restartAgent(@Param('id') id: string) {
    const node = await this.prisma.node.findUnique({ where: { id } });
    return {
      message: 'Agent restart requested (host-level)',
      nodeId: id,
      provider: node?.provider,
    };
  }

  @Post('nodes/:id/retry-onboard')
  @Audit({ action: 'node.retry_onboard', resource: 'Node' })
  @ApiOperation({
    summary:
      'Re-queue SSH onboard for an existing node using stored credentials (install Docker/agent again).',
  })
  retryOnboard(@Param('id') id: string) {
    return this.nodeOnboarding.retryOnboard(id);
  }

  @Post('nodes/:id/reconcile-containers')
  @Audit({ action: 'node.reconcile_containers', resource: 'Node' })
  @ApiOperation({
    summary:
      'Ask the node agent to enumerate live containers and raise the node allocated_* counters to cover them, so the scheduler never sells capacity already consumed by pre-existing instances.',
  })
  async reconcileContainers(@Param('id') id: string) {
    const node = await this.prisma.node.findUnique({ where: { id } });
    if (!node) throw new AppError('NOT_FOUND', 'Node not found', 404);
    const adapter = this.adapters.forNode({
      id: node.id,
      provider: node.provider,
      agentUrl: node.agentUrl ?? undefined,
    });
    const containers = await adapter.listContainers();
    return this.nodes.reconcileContainers(id, containers);
  }

  @Get('instances')
  async adminInstances(@Query() q: PaginationQueryDto) {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.instance.count({ where: { deletedAt: null } }),
      this.prisma.instance.findMany({
        where: { deletedAt: null },
        include: { plan: true, user: { select: { email: true } }, node: true },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    ]);
    return { items, meta: { page: q.page, limit: q.limit, total } };
  }

  @Get('instances/:id')
  adminInstance(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.instances.get(user.id, id, 'ADMIN');
  }

  @Post('instances/:id/suspend')
  @Audit({ action: 'instance.suspend', resource: 'Instance' })
  async suspend(@Param('id') id: string) {
    await this.prisma.instance.update({ where: { id }, data: { status: 'SUSPENDED' } });
    return { message: 'Instance suspended' };
  }

  @Post('instances/:id/resume')
  @Audit({ action: 'instance.resume', resource: 'Instance' })
  async resume(@Param('id') id: string) {
    await this.prisma.instance.update({ where: { id }, data: { status: 'STOPPED' } });
    return { message: 'Instance resumed (stopped). Customer can start it.' };
  }

  @Post('instances/:id/move')
  @Audit({ action: 'instance.move', resource: 'Instance' })
  async move(@Param('id') id: string, @Body() dto: MoveDto) {
    const instance = await this.prisma.instance.findUnique({
      where: { id },
      include: { plan: true, node: true },
    });
    if (!instance?.node) return { message: 'Instance has no node' };
    await this.scheduler.releaseCapacity(instance.node.id, {
      cpu: instance.plan.cpu,
      ramMb: instance.plan.ramMb,
      storageGb: instance.plan.storageGb,
    });
    const ok = await this.scheduler.reserveCapacity(dto.targetNodeId, {
      cpu: instance.plan.cpu,
      ramMb: instance.plan.ramMb,
      storageGb: instance.plan.storageGb,
    });
    if (!ok) {
      await this.scheduler.reserveCapacity(instance.node.id, {
        cpu: instance.plan.cpu,
        ramMb: instance.plan.ramMb,
        storageGb: instance.plan.storageGb,
      });
      return { message: 'Target node has no capacity' };
    }
    await this.prisma.instance.update({ where: { id }, data: { nodeId: dto.targetNodeId } });
    return {
      message: 'Instance reassigned (live migrate is post-MVP)',
      targetNodeId: dto.targetNodeId,
    };
  }

  @Get('instances/:id/logs')
  async logs(@Param('id') id: string) {
    // Mongo Prisma has no Postgres-style JSON path filter; filter in app.
    const rows = await this.prisma.auditLog.findMany({
      where: { resource: 'Instance' },
      orderBy: { timestamp: 'desc' },
      take: 500,
    });
    return rows
      .filter((row) => {
        const meta = row.metadata as { params?: { id?: string } } | null;
        return meta?.params?.id === id;
      })
      .slice(0, 100);
  }

  @Get('customers')
  async customers(@Query() q: PaginationQueryDto) {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { role: 'CUSTOMER' } }),
      this.prisma.user.findMany({
        where: { role: 'CUSTOMER' },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          createdAt: true,
          _count: { select: { instances: true } },
        },
      }),
    ]);
    return { items, meta: { page: q.page, limit: q.limit, total } };
  }

  @Get('customers/:id')
  async customer(@Param('id') id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { instances: true, subscriptions: true, payments: { take: 20 }, wallet: true },
    });
    if (!user) return null;
    return {
      ...user,
      walletBalance: user.wallet?.balance ?? 0,
    };
  }

  @Get('customers/:id/wallet')
  @ApiOperation({ summary: 'Customer wallet balance and recent ledger entries' })
  customerWallet(@Param('id') id: string) {
    return this.wallet.getWallet(id);
  }

  @Get('wallet-transactions')
  @ApiOperation({ summary: 'Paginated wallet ledger' })
  async walletTransactions(
    @Query() q: PaginationQueryDto,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    const where: Record<string, unknown> = {};
    if (status) where.status = status.toUpperCase();
    if (type) where.type = type.toUpperCase();
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.walletTransaction.count({ where }),
      this.prisma.walletTransaction.findMany({
        where,
        include: {
          wallet: { select: { userId: true, user: { select: { email: true, name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    ]);
    return {
      items: rows.map((t) => ({
        id: t.id,
        reference: t.reference,
        customerId: t.wallet.userId,
        customerEmail: t.wallet.user.email,
        customerName: t.wallet.user.name,
        amount: t.amount,
        type: t.type,
        status: t.status,
        description: t.description,
        createdAt: t.createdAt.toISOString(),
      })),
      meta: paginationMeta(q.page, q.limit, total),
    };
  }

  @Post('wallet-transactions/:reference/retry-verify')
  @Audit({ action: 'wallet.retry_verify', resource: 'WalletTransaction' })
  @ApiOperation({ summary: 'Re-verify a pending wallet funding reference via Paystack' })
  async retryWalletVerify(@Param('reference') reference: string) {
    const tx = await this.prisma.walletTransaction.findUnique({
      where: { reference },
      include: { wallet: true },
    });
    if (!tx) return { status: 'NOT_FOUND' };
    if (tx.status === 'SUCCESS') return { status: 'SUCCESS' };
    await this.wallet.processWalletWebhook(reference);
    const refreshed = await this.prisma.walletTransaction.findUnique({ where: { reference } });
    return { status: refreshed?.status ?? 'UNKNOWN' };
  }

  @Post('customers/:id/suspend')
  @Audit({ action: 'customer.suspend', resource: 'User' })
  async suspendCustomer(@Param('id') id: string) {
    await this.prisma.user.update({ where: { id }, data: { status: UserStatus.SUSPENDED } });
    return { message: 'Customer suspended' };
  }

  @Get('plans')
  @ApiOperation({ summary: 'List all catalog plans including DISABLED' })
  listPlans() {
    return this.plans.adminList();
  }

  @Post('plans')
  @Audit({ action: 'plan.create', resource: 'Plan' })
  @ApiOperation({ summary: 'Create a catalog plan shown on customer deploy and pricing' })
  createPlan(@Body() dto: PlanCreateDto) {
    return this.plans.adminCreate(dto);
  }

  @Patch('plans/:id')
  @Audit({ action: 'plan.update', resource: 'Plan' })
  patchPlan(@Param('id') id: string, @Body() dto: PlanPatchDto) {
    return this.plans.adminUpdate(id, dto);
  }

  @Get('payments')
  payments(@Query() q: PaginationQueryDto) {
    return this.billing.listPayments(q.page, q.limit);
  }

  @Post('payments/:reference/retry-verification')
  @Audit({ action: 'payment.retry_verify', resource: 'Payment' })
  retryPay(@Param('reference') reference: string) {
    return this.billing.retryVerification(reference);
  }

  @Get('subscriptions')
  subscriptions(@Query() q: PaginationQueryDto) {
    return this.prisma.subscription.findMany({
      include: { user: { select: { email: true } }, plan: true, instance: true },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    });
  }

  @Get('usage/aggregate')
  async usageAgg() {
    const count = await this.prisma.usageMetric.count();
    return { samples: count };
  }

  @Get('incidents')
  incidents() {
    return this.status.incidents();
  }

  @Post('incidents')
  @Audit({ action: 'incident.create', resource: 'Incident' })
  createIncident(@Body() dto: IncidentDto) {
    return this.status.createIncident(dto);
  }

  @Patch('incidents/:id')
  @Audit({ action: 'incident.update', resource: 'Incident' })
  patchIncident(@Param('id') id: string, @Body() dto: Partial<IncidentDto>) {
    return this.status.patchIncident(id, dto);
  }

  @Get('abuse-queue')
  abuseQueue(@Query() q: PaginationQueryDto) {
    return this.abuse.list(q.page, q.limit);
  }

  @Post('abuse-queue/:id/resolve')
  @Audit({ action: 'abuse.resolve', resource: 'AbuseCase' })
  resolveAbuse(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.abuse.resolve(id, user.id);
  }

  @Get('audit-logs')
  auditLogs(@Query() q: PaginationQueryDto & { userId?: string; resource?: string }) {
    return this.audit.list(q.page, q.limit, { userId: q.userId, resource: q.resource });
  }

  @Get('settings')
  getSettings() {
    return this.settings.all();
  }

  @Patch('settings')
  @Audit({ action: 'settings.update', resource: 'SystemSetting' })
  patchSettings(@Body() body: Record<string, unknown>) {
    return this.settings.patch(body);
  }
}
