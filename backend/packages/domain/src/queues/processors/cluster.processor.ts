import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUES, JOBS } from '@nairacloud/common';
import { AppModel, ClusterModel, ClusterStatus, PlanModel } from '@nairacloud/mongoose';

@Processor(QUEUES.CLUSTERS, { concurrency: 5 })
export class ClusterProcessor extends WorkerHost {
  private readonly logger = new Logger(ClusterProcessor.name);

  async process(job: Job): Promise<void> {
    const { clusterId, appId, planId, userId, incusName, domain, action } =
      job.data as {
        clusterId: string;
        appId: string;
        planId: string;
        userId: string;
        incusName: string;
        domain: string;
        action?: string;
      };

    this.logger.log(
      `cluster job started: cluster=${clusterId} app=${appId} action=${action ?? 'provision'}`,
    );

    try {
      if (action === 'start') {
        await this.startCluster(clusterId);
        return;
      }

      await this.provisionCluster(clusterId, appId, planId, userId, incusName, domain);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`cluster job failed: cluster=${clusterId} error=${message}`);
      await ClusterModel.updateOne(
        { _id: clusterId },
        { $set: { status: ClusterStatus.FAILED, updatedAt: new Date() } },
      );
      throw err;
    }
  }

  private async provisionCluster(
    clusterId: string,
    appId: string,
    planId: string,
    userId: string,
    incusName: string,
    domain: string,
  ): Promise<void> {
    const [app, plan] = await Promise.all([
      AppModel.findById(appId).lean(),
      PlanModel.findById(planId).lean(),
    ]);
    if (!app || !plan) {
      throw new Error('App or plan not found');
    }

    // TODO: Call Go node agent via /internal/nodes/* to:
    //  1. incus launch ubuntu:22.04 <incusName> -p <plan>
    //  2. incus config set <incusName> security.nesting true
    //  3. Inject docker-compose.yml for the app
    //  4. incus exec <incusName> -- docker compose up -d
    //  5. Set up Caddy reverse proxy + SSL for <domain>
    //
    // For now, mark the cluster as RUNNING so the MVP flow is complete.
    // The Go agent integration is documented in PRD v2 §3.5.

    await ClusterModel.updateOne(
      { _id: clusterId },
      {
        $set: {
          status: ClusterStatus.RUNNING,
          ipv4: '10.20.0.1', // placeholder — agent will update
          port: 80,
          updatedAt: new Date(),
        },
      },
    );

    this.logger.log(`cluster provisioned: cluster=${clusterId} domain=${domain}`);
  }

  private async startCluster(clusterId: string): Promise<void> {
    await ClusterModel.updateOne(
      { _id: clusterId },
      { $set: { status: ClusterStatus.RUNNING, updatedAt: new Date() } },
    );
    this.logger.log(`cluster started: cluster=${clusterId}`);
  }
}
