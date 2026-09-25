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
import {
  AuditLogModel,
  InstanceModel,
  InstanceStatus,
  NodeModel,
  PaymentModel,
  PlanModel,
  PlanStatus,
  SubscriptionModel,
  UsageMetricModel,
  UserModel,
  UserStatus,
  WalletModel,
  WalletTransactionModel,
} from '@nairacloud/mongoose';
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
import { NotificationsService } from '../notifications/notifications.service';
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

class AbuseResolveDto {
  @IsString()
  status!: 'RESOLVED' | 'DISMISSED';

  @IsOptional()
  @IsString()
  action?: 'none' | 'suspendInstance' | 'suspendAccount' | 'terminateAccount';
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
    private readonly nodes: NodesService,
    private readonly nodeOnboarding: NodeOnboardingService,
    private readonly instances: InstancesService,
    private readonly plans: PlansService,
    private readonly billing: BillingService,
    private readonly wallet: WalletService,
    private readonly status: StatusPageService,
    private readonly abuse: AbuseService,
    private readonly audit: AuditLogService,
    private readonly notifications: NotificationsService,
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

    const [users, instances, running, pendingOrders, nodes, payments] = await Promise.all([
      UserModel.countDocuments({ status: 'ACTIVE' }),
      InstanceModel.countDocuments({ deletedAt: null, status: { $ne: 'DELETED' } }),
      InstanceModel.countDocuments({ status: 'RUNNING' }),
      InstanceModel.countDocuments({
        deletedAt: null,
        status: { $in: [InstanceStatus.CREATING, InstanceStatus.WAITLISTED] },
      }),
      (await NodeModel.find().lean()) as any[],
      PaymentModel.aggregate(
        [
          {
            $match: {
              status: 'SUCCESS',
              createdAt: { $gte: new Date(Date.now() - 86400_000) },
            },
          },
          {
            $group: {
              _id: null as string | null,
              sum: { $sum: '$amountNgn' },
              count: { $sum: 1 },
            },
          },
        ],
        { auto: true },
      ),
    ]);
    const agg = payments[0] as { sum?: number; count?: number } | undefined;
    const payload = {
      users,
      instances,
      running,
      pendingOrders,
      nodes: nodes.map((n) => ({
        id: n._id,
        name: n.name,
        status: n.status,
        allocatedRamMb: n.allocatedRamMb,
        totalRamMb: n.totalRamMb,
        usedRamMb: (n.lastHeartbeatMeta as { usedRamMb?: number } | null)?.usedRamMb ?? null,
      })),
      revenue24hNgn: agg?.sum ?? 0,
      payments24h: agg?.count ?? 0,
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
    const node = (await NodeModel.findOne({ _id: id }).lean()) as any;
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
    const node = (await NodeModel.findOne({ _id: id }).lean()) as any;
    if (!node) throw new AppError('NOT_FOUND', 'Node not found', 404);
    const adapter = this.adapters.forNode({
      id: String(node._id),
      provider: node.provider,
      agentUrl: node.agentUrl ?? undefined,
    });
    const containers = await adapter.listContainers();
    return this.nodes.reconcileContainers(String(node._id), containers);
  }

  @Get('instances')
  async adminInstances(@Query() q: PaginationQueryDto) {
    const [total, rows] = await Promise.all([
      InstanceModel.countDocuments({ deletedAt: null }),
      (await InstanceModel.find({ deletedAt: null })
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean()) as any[],
    ]);
    const items = await Promise.all(
      rows.map(async (i: any) => {
        const [plan, user, node] = await Promise.all([
          (await PlanModel.findOne({ _id: i.planId }).lean()) as any,
          (await UserModel.findOne({ _id: i.userId }).select({ email: 1 }).lean()) as any,
          (await NodeModel.findOne({ _id: i.nodeId }).lean()) as any,
        ]);
        return {
          ...i,
          id: String(i._id),
          plan: plan ? { ...plan, id: String(plan._id) } : null,
          user: user ? { email: user.email } : null,
          node: node ? { ...node, id: String(node._id) } : null,
        };
      }),
    );
    return { items, meta: { page: q.page, limit: q.limit, total } };
  }

  @Get('orders')
  @ApiOperation({
    summary:
      'Placed orders in lifecycle order (newest first). stage: PENDING (awaiting capacity), PROVISIONING, LIVE, SUSPENDED, ERROR.',
  })
  async adminOrders(
    @Query() q: PaginationQueryDto,
    @Query('stage') stage?: string,
  ) {
    const where: Record<string, unknown> = {
      deletedAt: null,
      status: { $ne: InstanceStatus.DELETED },
    };
    if (stage) {
      const stages: Record<string, any> = {
        PENDING: { $in: [InstanceStatus.CREATING, InstanceStatus.WAITLISTED] },
        PROVISIONING: {
          $in: [
            InstanceStatus.BOOTING,
            InstanceStatus.REBUILDING,
            InstanceStatus.RESTARTING,
            InstanceStatus.STOPPING,
          ],
        },
        LIVE: { $in: [InstanceStatus.RUNNING, InstanceStatus.STOPPED, InstanceStatus.DEGRADED] },
        SUSPENDED: InstanceStatus.SUSPENDED,
        ERROR: InstanceStatus.ERROR,
      };
      where.status = stages[stage.toUpperCase()] ?? where.status;
    }
    const [pendingCount, total, rows] = await Promise.all([
      InstanceModel.countDocuments({
        deletedAt: null,
        status: { $in: [InstanceStatus.CREATING, InstanceStatus.WAITLISTED] },
      }),
      InstanceModel.countDocuments(where),
      (await InstanceModel.find(where)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean()) as any[],
    ]);
    const items = await Promise.all(
      rows.map(async (i: any) => {
        const [plan, user, node] = await Promise.all([
          (await PlanModel.findOne({ _id: i.planId }).lean()) as any,
          (await UserModel.findOne({ _id: i.userId }).select({ email: 1, name: 1 }).lean()) as any,
          i.nodeId ? ((await NodeModel.findOne({ _id: i.nodeId }).select({ name: 1, provider: 1, region: 1 }).lean()) as any) : null,
        ]);
        const out = { ...i };
        delete out.rootPasswordEnc;
        return {
          ...out,
          id: String(i._id),
          stage: orderStage(i.status),
          plan: plan ? { id: String(plan._id), name: plan.name, cpu: plan.cpu, ramMb: plan.ramMb, storageGb: plan.storageGb, priceNgn: plan.priceNgn } : null,
          user: user ? { id: String(user._id), email: user.email, name: user.name } : null,
          node: node ? { ...node, id: String(node._id) } : null,
        };
      }),
    );
    return { items, pending: pendingCount, meta: { page: q.page, limit: q.limit, total } };
  }

  @Get('instances/:id')
  adminInstance(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.instances.get(user.id, id, 'ADMIN');
  }

  @Post('instances/:id/suspend')
  @Audit({ action: 'instance.suspend', resource: 'Instance' })
  async suspend(@Param('id') id: string) {
    await InstanceModel.updateOne({ _id: id }, { $set: { status: 'SUSPENDED' } });
    return { message: 'Instance suspended' };
  }

  @Post('instances/:id/resume')
  @Audit({ action: 'instance.resume', resource: 'Instance' })
  async resume(@Param('id') id: string) {
    await InstanceModel.updateOne({ _id: id }, { $set: { status: 'STOPPED' } });
    return { message: 'Instance resumed (stopped). Customer can start it.' };
  }

  @Post('instances/:id/move')
  @Audit({ action: 'instance.move', resource: 'Instance' })
  async move(@Param('id') id: string, @Body() dto: MoveDto) {
    const instance = (await InstanceModel.findOne({ _id: id }).lean()) as any;
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    const [plan, node] = await Promise.all([
      (await PlanModel.findOne({ _id: instance.planId }).lean()) as any,
      (await NodeModel.findOne({ _id: instance.nodeId }).lean()) as any,
    ]);
    if (!node) return { message: 'Instance has no node' };
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);
    await this.scheduler.releaseCapacity(String(node._id), {
      cpu: plan.cpu,
      ramMb: plan.ramMb,
      storageGb: plan.storageGb,
    });
    const ok = await this.scheduler.reserveCapacity(dto.targetNodeId, {
      cpu: plan.cpu,
      ramMb: plan.ramMb,
      storageGb: plan.storageGb,
    });
    if (!ok) {
      await this.scheduler.reserveCapacity(String(node._id), {
        cpu: plan.cpu,
        ramMb: plan.ramMb,
        storageGb: plan.storageGb,
      });
      return { message: 'Target node has no capacity' };
    }
    await InstanceModel.updateOne({ _id: id }, { $set: { nodeId: dto.targetNodeId } });
    return {
      message: 'Instance reassigned (live migrate is post-MVP)',
      targetNodeId: dto.targetNodeId,
    };
  }

  @Get('instances/:id/logs')
  async logs(@Param('id') id: string) {
    const rows = (await AuditLogModel.find({ resource: 'Instance' })
      .sort({ timestamp: -1 })
      .limit(500)
      .lean()) as any[];
    return rows
      .filter((row) => {
        const meta = row.metadata as { params?: { id?: string } } | null;
        return meta?.params?.id === id;
      })
      .slice(0, 100)
      .map((row) => ({ ...row, id: String(row._id) }));
  }

  @Get('customers')
  async customers(@Query() q: PaginationQueryDto) {
    const [total, rows] = await Promise.all([
      UserModel.countDocuments({ role: 'CUSTOMER' }),
      (await UserModel.find({ role: 'CUSTOMER' })
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .select({ id: true, email: true, name: true, status: true, createdAt: true })
        .lean()) as any[],
    ]);
    const counts = await InstanceModel.aggregate<{ _id: string; count: number }>([
      { $match: { userId: { $in: rows.map((r) => String(r._id)) } } },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    const items = rows.map((r) => ({
      id: String(r._id),
      email: r.email,
      name: r.name,
      status: r.status,
      createdAt: r.createdAt,
      _count: { instances: countMap.get(String(r._id)) ?? 0 },
    }));
    return { items, meta: { page: q.page, limit: q.limit, total } };
  }

  @Get('customers/:id')
  async customer(@Param('id') id: string) {
    const user = (await UserModel.findOne({ _id: id }).lean()) as any;
    if (!user) return null;
    const [instances, subscriptions, payments, wallet] = await Promise.all([
      (await InstanceModel.find({ userId: id }).sort({ createdAt: -1 }).lean()) as any[],
      (await SubscriptionModel.find({ userId: id }).sort({ createdAt: -1 }).lean()) as any[],
      (await PaymentModel.find({ userId: id }).sort({ createdAt: -1 }).limit(20).lean()) as any[],
      (await WalletModel.findOne({ userId: id }).lean()) as any,
    ]);
    return {
      ...user,
      _id: String(user._id),
      instances: instances.map((i) => ({ ...i, id: String(i._id) })),
      subscriptions: subscriptions.map((s) => ({ ...s, id: String(s._id) })),
      payments: payments.map((p) => ({ ...p, id: String(p._id) })),
      wallet: wallet ? { ...wallet, id: String(wallet._id) } : null,
      walletBalance: wallet?.balance ?? 0,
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
    const [total, rows] = await Promise.all([
      WalletTransactionModel.countDocuments(where),
      (await WalletTransactionModel.find(where)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean()) as any[],
    ]);
    const walletIds = [...new Set(rows.map((t) => String(t.walletId)))];
    const wallets = (await WalletModel.find({ _id: { $in: walletIds } }).lean()) as any[];
    const walletMap = new Map(wallets.map((w) => [String(w._id), w]));
    const userIds = [...new Set(wallets.map((w) => w.userId))];
    const users = (await UserModel.find({ _id: { $in: userIds } })
      .select({ email: 1, name: 1 })
      .lean()) as any[];
    const userMap = new Map(users.map((u) => [String(u._id), u]));
    return {
      items: rows.map((t) => {
        const wallet = walletMap.get(String(t.walletId));
        const u = wallet ? userMap.get(wallet.userId) : undefined;
        return {
          id: String(t._id),
          reference: t.reference,
          customerId: wallet?.userId,
          customerEmail: u?.email,
          customerName: u?.name,
          amount: t.amount,
          type: t.type,
          status: t.status,
          description: t.description,
          createdAt: t.createdAt?.toISOString?.() ?? String(t.createdAt),
        };
      }),
      meta: paginationMeta(q.page, q.limit, total),
    };
  }

  @Post('wallet-transactions/:reference/retry-verify')
  @Audit({ action: 'wallet.retry_verify', resource: 'WalletTransaction' })
  @ApiOperation({ summary: 'Re-verify a pending wallet funding reference via Paystack' })
  async retryWalletVerify(@Param('reference') reference: string) {
    const tx = (await WalletTransactionModel.findOne({ reference }).lean()) as any;
    if (!tx) return { status: 'NOT_FOUND' };
    if (tx.status === 'SUCCESS') return { status: 'SUCCESS' };
    await this.wallet.processWalletWebhook(reference);
    const refreshed = (await WalletTransactionModel.findOne({ reference }).lean()) as any;
    return { status: refreshed?.status ?? 'UNKNOWN' };
  }

  @Post('customers/:id/suspend')
  @Audit({ action: 'customer.suspend', resource: 'User' })
  async suspendCustomer(@Param('id') id: string) {
    await UserModel.updateOne({ _id: id }, { $set: { status: UserStatus.SUSPENDED } });
    return { message: 'Customer suspended' };
  }

  @Post('customers/:id/terminate')
  @Audit({ action: 'customer.terminate', resource: 'User' })
  @ApiOperation({ summary: 'Terminate an account for AUP violation. Instances are stopped now and data is removed after 14 days.' })
  async terminateCustomer(@Param('id') id: string) {
    const user = await UserModel.findOne({ _id: id });
    if (!user) throw new AppError('NOT_FOUND', 'Customer not found', 404);
    const instances = await InstanceModel.find({
      userId: id,
      deletedAt: null,
      status: { $ne: InstanceStatus.DELETED },
    });
    for (const instance of instances) {
      await InstanceModel.updateOne(
        { _id: instance.id },
        { $set: { status: InstanceStatus.SUSPENDED } },
      );
    }
    await UserModel.updateOne(
      { _id: id },
      { $set: { status: UserStatus.TERMINATED, terminatedAt: new Date() } },
    );
    const hostname = instances[0]?.hostname ?? null;
    await this.notifications.abuseSuspended(id, hostname);
    return { message: 'Account terminated; instances stopped and scheduled for deletion in 14 days' };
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
  async subscriptions(@Query() q: PaginationQueryDto) {
    const rows = (await SubscriptionModel.find()
      .sort({ createdAt: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean()) as any[];
    const [users, plans, instances] = await Promise.all([
      (await UserModel.find({ _id: { $in: [...new Set(rows.map((s) => s.userId))] } })
        .select({ email: 1 })
        .lean()) as any[],
      (await PlanModel.find({ _id: { $in: [...new Set(rows.map((s) => s.planId))] } }).lean()) as any[],
      (await InstanceModel.find({ _id: { $in: [...new Set(rows.map((s) => s.instanceId))] } }).lean()) as any[],
    ]);
    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const planMap = new Map(plans.map((p) => [String(p._id), p]));
    const instanceMap = new Map(instances.map((i) => [String(i._id), i]));
    return rows.map((s) => ({
      ...s,
      id: String(s._id),
      user: userMap.get(s.userId)
        ? { email: userMap.get(s.userId)!.email }
        : null,
      plan: planMap.get(s.planId)
        ? { ...planMap.get(s.planId)!, id: String(planMap.get(s.planId)!._id) }
        : null,
      instance: instanceMap.get(s.instanceId)
        ? { ...instanceMap.get(s.instanceId)!, id: String(instanceMap.get(s.instanceId)!._id) }
        : null,
    }));
  }

  @Get('usage/aggregate')
  async usageAgg() {
    const count = await UsageMetricModel.countDocuments();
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
  resolveAbuse(@Param('id') id: string, @Body() dto: AbuseResolveDto, @CurrentUser() user: AuthenticatedUser) {
    return this.abuse.resolve(id, user.id, dto.status, dto.action ?? 'none');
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

const PENDING_ORDER_STATUSES: InstanceStatus[] = [
  InstanceStatus.CREATING,
  InstanceStatus.WAITLISTED,
];
const PROVISIONING_ORDER_STATUSES: InstanceStatus[] = [
  InstanceStatus.BOOTING,
  InstanceStatus.REBUILDING,
  InstanceStatus.RESTARTING,
  InstanceStatus.STOPPING,
];
const LIVE_ORDER_STATUSES: InstanceStatus[] = [
  InstanceStatus.RUNNING,
  InstanceStatus.STOPPED,
  InstanceStatus.DEGRADED,
];

function orderStage(status: string): 'PENDING' | 'PROVISIONING' | 'LIVE' | 'SUSPENDED' | 'ERROR' {
  if (PENDING_ORDER_STATUSES.includes(status as InstanceStatus)) return 'PENDING';
  if (PROVISIONING_ORDER_STATUSES.includes(status as InstanceStatus)) return 'PROVISIONING';
  if (LIVE_ORDER_STATUSES.includes(status as InstanceStatus)) return 'LIVE';
  if (status === InstanceStatus.SUSPENDED) return 'SUSPENDED';
  return 'ERROR';
}