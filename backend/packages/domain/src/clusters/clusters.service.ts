import { Injectable, Logger } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import {
  AppModel,
  ClusterModel,
  ClusterStatus,
  PlanModel,
  UserModel,
} from '@nairacloud/mongoose';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUES, JOBS } from '@nairacloud/common';

/**
 * Recommendation engine — validates that a plan can run an app before any
 * provisioning happens. Mirrors PRD v2 §3.4.
 */
export interface RecommendationResult {
  ok: boolean;
  reason?: string;
  recommendedPlanId?: string;
  warning?: string;
  expected?: Record<string, unknown>;
}

/**
 * Expected performance lookup table (PRD v2 §3.4 getExpected).
 * Keyed by {appSlug}-{planSlug}.
 */
const EXPECTED_PERFORMANCE: Record<string, Record<string, unknown>> = {
  'chatwoot-starter': {
    agents: 10,
    conversations: '1,000/month',
    latency: '600ms',
    note: 'Good for small teams testing the waters.',
  },
  'chatwoot-pro': {
    agents: 50,
    conversations: '10,000/month',
    latency: '300ms',
    note: 'Recommended for growing support teams.',
  },
  'chatwoot-scale': {
    agents: 200,
    conversations: '50,000/month',
    latency: '150ms',
    note: 'High-volume production support.',
  },
  'n8n-starter': {
    workflows: 5,
    executions: '1,000/month',
    latency: '800ms',
    note: 'Light automation for personal use.',
  },
  'n8n-pro': {
    workflows: 25,
    executions: '10,000/month',
    latency: '400ms',
    note: 'Recommended for team automation.',
  },
  'n8n-scale': {
    workflows: 100,
    executions: '100,000/month',
    latency: '200ms',
    note: 'Enterprise automation workloads.',
  },
  'wordpress-starter': {
    users: 5,
    monthlyVisitors: '10,000',
    latency: '500ms',
    note: 'Small blog or portfolio site.',
  },
  'wordpress-pro': {
    users: 25,
    monthlyVisitors: '100,000',
    latency: '300ms',
    note: 'Recommended for business sites.',
  },
  'wordpress-scale': {
    users: 100,
    monthlyVisitors: '1,000,000',
    latency: '150ms',
    note: 'High-traffic production site.',
  },
};

@Injectable()
export class ClustersService {
  private readonly logger = new Logger(ClustersService.name);

  constructor(
    @InjectQueue(QUEUES.CLUSTERS) private readonly clustersQueue: Queue,
  ) {}

  /** List all active marketplace apps. */
  async listApps() {
    return AppModel.find({ status: 'ACTIVE' }).sort({ createdAt: 1 }).lean().then((a) => a as any[]);
  }

  /** Get a single app by slug or id. */
  async getApp(id: string) {
    const app = await AppModel.findOne({
      $or: [{ _id: id }, { slug: id }],
      status: 'ACTIVE',
    }).lean().then((a) => a as any);
    if (!app) throw new AppError('NOT_FOUND', 'App not found', 404);
    return app;
  }

  /** Recommendation engine — check app/plan fit BEFORE provisioning (PRD v2 §3.4). */
  recommend(appId: string, planId: string): Promise<RecommendationResult> {
    return this.check(appId, planId);
  }

  private async check(appId: string, planId: string): Promise<RecommendationResult> {
    const [app, plan] = await Promise.all([
      AppModel.findById(appId).lean().then((a) => a as any),
      PlanModel.findById(planId).lean().then((p) => p as any),
    ]);
    if (!app) throw new AppError('NOT_FOUND', 'App not found', 404);
    if (!plan || plan.status !== 'ACTIVE') {
      throw new AppError('NOT_FOUND', 'Plan not found', 404);
    }

    const key = `${app.slug}-${plan.slug ?? plan.id}`;
    const expected = EXPECTED_PERFORMANCE[key];

    if (plan.ramMb < app.minRam) {
      const recommended = await this.findPlanByRam(app.recommendedRam);
      return {
        ok: false,
        reason: `This app needs at least ${app.minRam} MB RAM. The ${plan.name} plan only has ${plan.ramMb} MB.`,
        recommendedPlanId: recommended?._id?.toString(),
      };
    }

    if (plan.ramMb < app.recommendedRam) {
      return {
        ok: true,
        warning: 'Your plan is below the recommended size. The app will run but may feel slow.',
        expected: expected ?? { note: 'Performance data not available yet.' },
      };
    }

    return { ok: true, expected: expected ?? { note: 'Performance data not available yet.' } };
  }

  private async findPlanByRam(ramMb: number) {
    return PlanModel.findOne({ ramMb: { $gte: ramMb }, status: 'ACTIVE' })
      .sort({ ramMb: 1 })
      .lean()
      .then((p) => p as any);
  }

  /** Create a cluster: validate recommendation, then queue provisioning (PRD v2 §3.3). */
  async createCluster(userId: string, dto: { appId: string; planId: string }) {
    const [app, plan] = await Promise.all([
      AppModel.findById(dto.appId).lean().then((a) => a as any),
      PlanModel.findById(dto.planId).lean().then((p) => p as any),
    ]);
    if (!app) throw new AppError('NOT_FOUND', 'App not found', 404);
    if (!plan || plan.status !== 'ACTIVE') {
      throw new AppError('NOT_FOUND', 'Plan not found', 404);
    }

    const rec = await this.check(dto.appId, dto.planId);
    if (!rec.ok) {
      throw new AppError(
        'PLAN_TOO_SMALL',
        rec.reason || 'Plan too small for this app',
        400,
        { recommendedPlanId: rec.recommendedPlanId },
      );
    }

    const user = await UserModel.findById(userId);
    if (!user) throw new AppError('NOT_FOUND', 'User not found', 404);

    const incusName = `cluster-${userId.slice(0, 8)}-${app.slug}`;
    const domain = `${app.slug}-${userId.slice(0, 8)}.nairacloud.app`;

    const cluster = await ClusterModel.create({
      userId,
      appId: dto.appId,
      planId: dto.planId,
      status: ClusterStatus.PROVISIONING,
      incusName,
      domain,
    });

    await this.clustersQueue.add(
      JOBS.CLUSTER_PROVISION,
      {
        clusterId: cluster.id,
        appId: dto.appId,
        planId: dto.planId,
        userId,
        incusName,
        domain,
      },
      { attempts: 3, backoff: { type: 'exponential', delay: 10_000 } },
    );

    return { cluster, recommendation: { ok: true, expected: rec.expected } };
  }

  /** List clusters for a user. */
  async listClusters(userId: string) {
    return ClusterModel.find({ userId }).sort({ createdAt: -1 }).lean().then((c) => c as any[]);
  }

  /** Get a cluster (owner only). */
  async getCluster(userId: string, id: string) {
    const cluster = await ClusterModel.findOne({ _id: id, userId })
      .lean()
      .then((c) => c as any);
    if (!cluster) throw new AppError('NOT_FOUND', 'Cluster not found', 404);
    return cluster;
  }

  /** Start a stopped cluster. */
  async startCluster(userId: string, id: string) {
    const cluster = await this.getCluster(userId, id);
    if (cluster.status === ClusterStatus.RUNNING) return cluster;
    await ClusterModel.updateOne(
      { _id: id },
      { $set: { status: ClusterStatus.PROVISIONING, updatedAt: new Date() } },
    );
    await this.clustersQueue.add(JOBS.CLUSTER_PROVISION, {
      clusterId: id,
      appId: cluster.appId,
      planId: cluster.planId,
      userId,
      incusName: cluster.incusName,
      domain: cluster.domain,
      action: 'start',
    });
    return { ...cluster, status: ClusterStatus.PROVISIONING };
  }

  /** Stop a running cluster. */
  async stopCluster(userId: string, id: string) {
    const cluster = await this.getCluster(userId, id);
    if (cluster.status === ClusterStatus.STOPPED) return cluster;
    await ClusterModel.updateOne(
      { _id: id },
      { $set: { status: ClusterStatus.STOPPED, updatedAt: new Date() } },
    );
    return { ...cluster, status: ClusterStatus.STOPPED };
  }

  /** Delete a cluster. */
  async deleteCluster(userId: string, id: string) {
    const cluster = await this.getCluster(userId, id);
    await ClusterModel.updateOne(
      { _id: id },
      { $set: { status: ClusterStatus.DELETING, updatedAt: new Date() } },
    );
    return { deleted: true, id };
  }
}

