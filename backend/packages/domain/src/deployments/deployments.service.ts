import { Injectable, NotFoundException } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { DeploymentModel, ProjectModel, type Deployment } from '@nairacloud/mongoose';

type DeploymentSummary = {
  id: string;
  projectId: string;
  projectName: string;
  runtime: string;
  state: string;
  live: boolean;
  trigger: string;
  commit: any;
  config: any;
  url: string | null;
  instanceId: string | null;
  createdAt: Date;
  durationSeconds: number | null;
};

@Injectable()
export class DeploymentsService {
  async listDeployments(
    userId: string,
    workspaceId: string,
    projectId?: string,
  ): Promise<DeploymentSummary[]> {
    const filter: Record<string, unknown> = { userId, workspaceId };
    if (projectId) filter.projectId = projectId;
    const deployments = await DeploymentModel.find(filter).sort({ createdAt: -1 }).limit(50).lean();
    return deployments.map((d) => this.summary(d as any));
  }

  async getDeployment(id: string, userId: string, workspaceId: string): Promise<Deployment | null> {
    const deployment = await DeploymentModel.findOne({ _id: id, userId, workspaceId }).lean();
    if (!deployment) return null;
    return deployment as unknown as Deployment;
  }

  async redeploy(
    userId: string,
    workspaceId: string,
    organizationId: string,
    projectId: string,
    input: { branch?: string; trigger?: 'git' | 'manual' | 'redeploy' | 'rollback' },
  ): Promise<Deployment> {
    const project = await ProjectModel.findOne({ _id: projectId, userId, workspaceId }).lean();
    if (!project) throw new NotFoundException('That project does not exist.');
    const projectDoc = project as any;

    const previousLive = await DeploymentModel.findOne({ projectId, live: true })
      .sort({ createdAt: -1 })
      .lean();
    const previousLiveId = (previousLive as any)?._id ?? null;

    const deployment = await DeploymentModel.create({
      organizationId,
      workspaceId,
      userId,
      projectId: projectDoc.id,
      projectName: projectDoc.name,
      runtime: projectDoc.runtime,
      state: 'QUEUED',
      trigger: input.trigger ?? 'redeploy',
      live: false,
      commit: {
        sha: 'redeploy-' + Date.now(),
        message: input.trigger === 'rollback' ? 'Rollback to previous release' : 'Redeploy',
        branch: input.branch ?? projectDoc.branch,
        author: { name: 'System', avatarUrl: null },
      },
      config: {
        runtimeVersion: null,
        buildCommand: projectDoc.config?.buildCommand ?? null,
        startCommand: projectDoc.config?.startCommand ?? null,
        port: projectDoc.config?.port ?? null,
      },
      url: null,
      instanceId: projectDoc.targetInstanceId ?? null,
      previousLiveId,
      durationSeconds: null,
    });
    return deployment as unknown as Deployment;
  }

  async rollback(
    userId: string,
    workspaceId: string,
    organizationId: string,
    projectId: string,
  ): Promise<Deployment> {
    const project = await ProjectModel.findOne({ _id: projectId, userId, workspaceId }).lean();
    if (!project) throw new NotFoundException('That project does not exist.');
    const previous = await DeploymentModel.findOne({ projectId, live: true })
      .sort({ createdAt: -1 })
      .lean();
    if (!previous)
      throw new AppError('NO_PREVIOUS_RELEASE', 'No previous live release to roll back to', 409);
    return this.redeploy(userId, workspaceId, organizationId, projectId, {
      branch: (project as any).branch,
      trigger: 'rollback',
    });
  }

  async getLogs(
    deploymentId: string,
    userId: string,
    workspaceId: string,
  ): Promise<{ lines: any[]; steps: any[]; done: boolean }> {
    const deployment = await DeploymentModel.findOne({
      _id: deploymentId,
      userId,
      workspaceId,
    }).lean();
    if (!deployment) throw new NotFoundException('Deployment not found');
    const state = (deployment as any).state;
    const done = state === 'RUNNING' || state === 'FAILED' || state === 'STOPPED';
    const lines: any[] = [];
    const steps: any[] = [
      {
        id: 'clone',
        label: 'Clone the repository',
        state: done ? 'succeeded' : 'running',
        startedAt: null,
        endedAt: null,
      },
      {
        id: 'install',
        label: 'Install dependencies',
        state: done ? 'succeeded' : 'pending',
        startedAt: null,
        endedAt: null,
      },
      {
        id: 'build',
        label: 'Build',
        state: done ? 'succeeded' : 'pending',
        startedAt: null,
        endedAt: null,
      },
      {
        id: 'deploy',
        label: 'Deploy to instance',
        state: done ? 'succeeded' : 'pending',
        startedAt: null,
        endedAt: null,
      },
      {
        id: 'runtime',
        label: 'Runtime health',
        state: state === 'RUNNING' ? 'succeeded' : 'pending',
        startedAt: null,
        endedAt: null,
      },
    ];
    return { lines, steps, done };
  }

  private summary(d: any): DeploymentSummary {
    return {
      id: d.id,
      projectId: d.projectId,
      projectName: d.projectName,
      runtime: d.runtime,
      state: d.state,
      live: d.live,
      trigger: d.trigger,
      commit: d.commit,
      config: d.config,
      url: d.url,
      instanceId: d.instanceId,
      createdAt: d.createdAt,
      durationSeconds: d.durationSeconds,
    };
  }
}
