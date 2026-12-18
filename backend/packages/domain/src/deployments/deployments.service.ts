import { createHash } from 'node:crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { DeploymentModel, InstanceModel, ProjectModel, type Deployment, type Project } from '@nairacloud/mongoose';
import { ReleaseDeploymentsService } from '../builds/release-deployments.service';
import { fetchGitHubSource, isCommitSha } from './github-source';

type DeploymentRow = Omit<Deployment, 'id'> & { _id: string; submissionError?: string };
type ProjectRow = Omit<Project, 'id'> & { _id: string };

type ReleaseSnapshot = NonNullable<Awaited<ReturnType<ReleaseDeploymentsService['getForAccount']>>>;

const LOG_STEPS = {
  clone: 'Fetch source',
  install: 'Install dependencies',
  build: 'Build application',
  deploy: 'Deploy candidate',
  runtime: 'Verify runtime',
};

@Injectable()
export class DeploymentsService {
  private readonly logger = new Logger(DeploymentsService.name);
  constructor(private readonly releases: ReleaseDeploymentsService) {}

  async listDeployments(userId: string, workspaceId: string, projectId?: string) {
    const rows = await DeploymentModel.find({ userId, workspaceId, ...(projectId ? { projectId } : {}) })
      .sort({ createdAt: -1 }).limit(50).lean<DeploymentRow[]>();
    return Promise.all(rows.map((row) => this.refresh({ ...row, id: String(row._id) } as Deployment)));
  }

  async getDeployment(id: string, userId: string, workspaceId: string) {
    const row = await DeploymentModel.findOne({ _id: id, userId, workspaceId }).lean<DeploymentRow | null>();
    if (!row) return null;
    return this.refresh({ ...row, id: String(row._id) } as Deployment);
  }

  async requireTarget(input: Pick<Project, 'userId' | 'workspaceId' | 'organizationId' | 'targetInstanceId'>) {
    if (!input.targetInstanceId) {
      throw new AppError('DEPLOY_TARGET_REQUIRED', 'Choose a running NairaCloud instance before deploying.', 422);
    }
    const target = await InstanceModel.findOne({
      _id: input.targetInstanceId,
      userId: input.userId,
      organizationId: input.organizationId,
      $or: [{ workspaceId: input.workspaceId }, { workspaceId: null }],
      partnerId: null,
      status: 'RUNNING',
      deletedAt: null,
    }).select({ _id: 1, rootPasswordEnc: 1, sshPort: 1, hostname: 1 })
      .lean<{ _id: string; rootPasswordEnc?: string; sshPort?: number; hostname: string } | null>();
    if (!target) {
      throw new AppError('INVALID_DEPLOY_TARGET', 'Choose a running instance you own in the current workspace.', 422);
    }
    if (!target.rootPasswordEnc || !target.sshPort) {
      throw new AppError('DEPLOY_TARGET_SSH_REQUIRED', 'Choose an instance with root password authentication and a reachable SSH endpoint.', 422);
    }
    return target;
  }

  async start(project: Project, options?: { branch?: string; trigger?: Deployment['trigger']; source?: Deployment }) {
    const target = await this.requireTarget(project);
    const branch = options?.branch?.trim() || options?.source?.commit.branch || project.branch;
    const pinned = (!options?.branch || options.branch === options.source?.commit.branch)
      && options?.source?.commit.sha && isCommitSha(options.source.commit.sha)
      ? options.source.commit.sha : undefined;
    const source = await fetchGitHubSource(project.repository, branch, pinned);
    const config = project.config;
    const defaultStart = project.runtime === 'vite'
      ? 'python3 -m http.server "$PORT" --bind 0.0.0.0 --directory dist'
      : project.runtime === 'static' ? 'python3 -m http.server "$PORT" --bind 0.0.0.0' : 'npm start';
    const startCommand = config.startCommand?.trim() || defaultStart;
    const port = config.port ?? 3000;
    const deployment = await this.create(project, {
      sha: source.sha, branch,
      message: pinned ? options?.source?.commit.message ?? source.message : source.message,
      author: pinned ? options?.source?.commit.author : { name: source.author, avatarUrl: null },
    }, options?.trigger ?? 'git');

    return this.submit(deployment, () => this.releases.submitForAccount(project.userId, {
      deploymentId: deployment.id,
      instanceId: String(target._id),
      projectId: project.id,
      projectName: project.slug,
      artifactBase64: source.archive.toString('base64'),
      sha256: createHash('sha256').update(source.archive).digest('hex'),
      buildCommand: config.buildCommand ?? undefined,
      rootDirectory: config.rootDirectory ?? undefined,
      outputDirectory: project.runtime === 'vite' ? 'dist' : undefined,
      stripTopLevel: true,
      env: Object.fromEntries((project.env ?? []).flatMap(({ key, value }) => value === null ? [] : [[key, value]])),
      startCommand,
      port,
    }));
  }

  async redeploy(source: Deployment, input: { branch?: string; trigger?: Deployment['trigger'] }) {
    const project = await this.requireProject(source);
    if (input.trigger === 'rollback') return this.rollback(source);
    return this.start(project, { branch: input.branch, trigger: input.trigger ?? 'redeploy', source });
  }

  async rollback(source: Deployment) {
    const project = await this.requireProject(source);
    await this.requireTarget(project);
    const release = await this.releases.getForAccount(source.userId, source.id);
    if (release?.status !== 'SUPERSEDED' || !release.artifactBytes || release.instanceId !== project.targetInstanceId) {
      throw new AppError('NO_PREVIOUS_RELEASE', 'Choose an earlier successful deployment to roll back to.', 409);
    }
    const deployment = await this.create(project, source.commit, 'rollback', source.config);
    return this.submit(deployment, () => this.releases.rollbackForAccount(source.userId, release.id, deployment.id));
  }

  async getLogs(deploymentId: string, userId: string, workspaceId: string) {
    const row = await DeploymentModel.findOne({ _id: deploymentId, userId, workspaceId }).lean<DeploymentRow | null>();
    if (!row) throw new NotFoundException('Deployment not found');
    const release = await this.releases.getForAccount(userId, deploymentId, true);
    const steps = Object.entries(LOG_STEPS).map(([id, label]) => {
      const events = (release?.events ?? []).filter((event: { step: string }) => event.step === id);
      const event = events.at(-1);
      return {
        id, label,
        state: event?.state ?? 'pending',
        startedAt: events.find((item: { state: string }) => item.state === 'running')?.at ?? null,
        endedAt: event && event.state !== 'running' ? event.at : null,
      };
    });
    const lines = [...(release?.logs ?? [])];
    const error = row.submissionError ?? release?.error ?? (!release && !isCommitSha(row.commit.sha)
      ? 'This deployment was never submitted to a build worker. Redeploy it from the dashboard.' : null);
    if (error) {
      lines.push({
        n: (lines.at(-1)?.n ?? 0) + 1,
        at: row.updatedAt.toISOString(),
        step: 'deploy',
        stream: 'stderr',
        text: error,
      });
    }
    const state = release && (release.status !== 'PENDING' || row.state !== 'FAILED')
      ? this.releaseState(release) : error ? 'FAILED' : row.state;
    return { lines, steps, done: state === 'RUNNING' || state === 'FAILED' || state === 'STOPPED' };
  }

  private async create(project: Project, commit: Deployment['commit'], trigger: Deployment['trigger'], config = project.config) {
    const row = await DeploymentModel.create({
      organizationId: project.organizationId, workspaceId: project.workspaceId, userId: project.userId,
      projectId: project.id, projectName: project.name, runtime: project.runtime,
      trigger, commit, config, instanceId: project.targetInstanceId,
    });
    return { ...row.toObject(), id: String(row._id) } as Deployment;
  }

  private async submit(deployment: Deployment, enqueue: () => Promise<unknown>) {
    try {
      await enqueue();
    } catch (error) {
      this.logger.warn(`Could not submit dashboard deployment ${deployment.id}: ${error instanceof Error ? error.message : 'unknown error'}`);
      await DeploymentModel.updateOne({ _id: deployment.id }, {
        $set: { state: 'FAILED', submissionError: 'The build could not be queued. Check the target instance and redeploy.' },
      });
      return { ...deployment, state: 'FAILED' as const };
    }
    return deployment;
  }

  private async requireProject(source: Deployment): Promise<Project> {
    const { projectId, userId, workspaceId } = source;
    const row = await ProjectModel.findOne({ _id: projectId, userId, workspaceId }).lean<ProjectRow | null>();
    if (!row) throw new NotFoundException('That project does not exist.');
    return { ...row, id: String(row._id) } as Project;
  }

  private async refresh(deployment: Deployment): Promise<Deployment> {
    const release = await this.releases.getForAccount(deployment.userId, deployment.id);
    if (!release && !isCommitSha(deployment.commit.sha) && deployment.state === 'QUEUED') {
      return { ...deployment, state: 'FAILED' };
    }
    if (!release || (release.status === 'PENDING' && deployment.state === 'FAILED')) return deployment;
    const state = this.releaseState(release);
    return {
      ...deployment,
      state,
      live: release.isActive,
      url: release.isActive ? release.url : null,
      durationSeconds: ['RUNNING', 'FAILED', 'STOPPED'].includes(state)
        ? Math.max(0, (new Date(release.updatedAt).getTime() - deployment.createdAt.getTime()) / 1000)
        : null,
    };
  }

  private releaseState(release: ReleaseSnapshot): Deployment['state'] {
    switch (release.status) {
      case 'PENDING': return 'QUEUED';
      case 'RUNNING':
        return release.events.some((event: { step: string }) => event.step === 'deploy') ? 'DEPLOYING' : 'BUILDING';
      case 'RETRYING': return 'QUEUED';
      case 'ACTIVE': return 'RUNNING';
      case 'SUPERSEDED': return 'STOPPED';
      default: return 'FAILED';
    }
  }
}
