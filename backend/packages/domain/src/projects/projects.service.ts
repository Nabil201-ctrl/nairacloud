import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import {
  InstanceModel,
  ProjectModel,
  DeploymentModel,
  type Project,
  type Deployment,
} from '@nairacloud/mongoose';

type ProjectSummary = {
  id: string;
  name: string;
  runtime: string;
  state: string;
  url: string | null;
  repository: string;
  branch: string;
  targetInstanceId: string | null;
  updatedAt: Date;
  latest: Deployment | null;
  recent: string[];
};

@Injectable()
export class ProjectsService {
  async listProjects(userId: string, workspaceId: string): Promise<ProjectSummary[]> {
    const projects = await ProjectModel.find({ userId, workspaceId })
      .sort({ updatedAt: -1 })
      .lean();
    const summaries: ProjectSummary[] = [];
    for (const project of projects) {
      summaries.push(await this.summarize(project as unknown as Project, false));
    }
    return summaries;
  }

  async getProject(id: string, userId: string, workspaceId: string): Promise<Project | null> {
    const project = await ProjectModel.findOne({ _id: id, userId, workspaceId }).lean();
    if (!project) return null;
    return project as unknown as Project;
  }

  async createProject(
    userId: string,
    workspaceId: string,
    organizationId: string,
    input: {
      name: string;
      repository: string;
      branch: string;
      runtime?: string | null;
      config: {
        buildCommand: string | null;
        startCommand: string | null;
        port: number | null;
        rootDirectory: string | null;
      };
      env: { key: string; value: string | null }[];
      /** Optional: deploy onto an existing running NairaCloud instance you own. */
      targetInstanceId?: string;
    },
  ): Promise<{ project: ProjectSummary; deployment: Deployment }> {
    const slug = input.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    if (!/^[a-z0-9-]{2,48}$/.test(slug)) {
      throw new AppError('VALIDATION_ERROR', 'Project name must contain letters or numbers', 400);
    }
    const clash = await ProjectModel.findOne({ workspaceId, slug }).lean();
    if (clash) throw new AppError('PROJECT_EXISTS', 'A project with that name already exists', 409);

    let targetInstanceId: string | null = null;

    // Buy-and-run: deploy onto an existing running instance you already own.
    if (input.targetInstanceId) {
      const targetInstance = await InstanceModel.findOne({
        _id: input.targetInstanceId,
        workspaceId,
      }).lean();
      if (!targetInstance || (targetInstance as any).status !== 'RUNNING') {
        throw new UnprocessableEntityException(
          'Choose a running NairaCloud instance in the current workspace as the deploy target.',
        );
      }
      targetInstanceId = input.targetInstanceId;
    }

    // GitHub-connect (Vercel-style) deploy: platform runs your app on its
    // managed runtime. No cluster provisioning required up front — upgrade
    // your plan / connect an instance later if needed.
    const project = await ProjectModel.create({
      organizationId,
      workspaceId,
      userId,
      name: input.name.trim(),
      slug,
      repository: input.repository,
      branch: input.branch,
      runtime: input.runtime ?? 'nextjs',
      config: input.config ?? { buildCommand: null, startCommand: null, port: null, rootDirectory: null },
      env: input.env ?? [],
      targetInstanceId,
      pendingPlanId: null,
      pendingImage: null,
      status: 'ACTIVE',
    });
    const projectDoc = project as unknown as Project;

    const deployment = await this.createDeployment(
      userId,
      workspaceId,
      organizationId,
      projectDoc,
      {
        trigger: 'git',
        commitSha: 'seed',
        commitMessage: 'Initial deploy',
        author: { name: 'System' },
      },
    );
    return { project: await this.summarize(projectDoc, false), deployment };
  }

  async updateProject(
    id: string,
    userId: string,
    workspaceId: string,
    update: {
      name?: string;
      branch?: string;
      config?: any;
      env?: { key: string; value: string | null }[];
    },
  ): Promise<Project | null> {
    await this.requireOwnedProject(id, userId, workspaceId);
    const updates: Record<string, unknown> = {};
    if (update.name !== undefined) {
      const name = update.name.trim();
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      if (!/^[a-z0-9-]{2,48}$/.test(slug)) {
        throw new AppError('VALIDATION_ERROR', 'Project name must contain letters or numbers', 400);
      }
      const clash = await ProjectModel.findOne({ workspaceId, slug, _id: { $ne: id } }).lean();
      if (clash)
        throw new AppError('PROJECT_EXISTS', 'A project with that name already exists', 409);
      updates.name = name;
      updates.slug = slug;
    }
    if (update.branch !== undefined) updates.branch = update.branch;
    if (update.config !== undefined) updates.config = update.config;
    if (update.env !== undefined) updates.env = update.env;
    updates.updatedAt = new Date();

    const updated = await ProjectModel.findOneAndUpdate(
      { _id: id, userId, workspaceId },
      { $set: updates },
      { new: true },
    ).lean();
    if (!updated) return null;
    return updated as unknown as Project;
  }

  async deleteProject(id: string, userId: string, workspaceId: string): Promise<void> {
    await this.requireOwnedProject(id, userId, workspaceId);
    await ProjectModel.deleteOne({ _id: id, userId, workspaceId });
  }

  async getEnvVars(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<{ key: string; value: string | null }[]> {
    await this.requireOwnedProject(id, userId, workspaceId);
    const project = await ProjectModel.findOne({ _id: id, userId, workspaceId }).lean();
    return (project as any)?.env ?? [];
  }

  async saveEnvVars(
    id: string,
    userId: string,
    workspaceId: string,
    values: { key: string; value: string | null }[],
  ): Promise<{ key: string; value: string | null }[]> {
    await this.requireOwnedProject(id, userId, workspaceId);
    const updated = await ProjectModel.findOneAndUpdate(
      { _id: id, userId, workspaceId },
      { $set: { env: values, updatedAt: new Date() } },
      { new: true },
    ).lean();
    if (!updated) throw new NotFoundException('That project does not exist.');
    return (updated as any).env ?? [];
  }

  async checkNameAvailability(
    userId: string,
    workspaceId: string,
    name: string,
  ): Promise<{ available: boolean; url: string; suggestion: string | null }> {
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const exists = await ProjectModel.findOne({ workspaceId, slug }).lean();
    if (exists) {
      return { available: false, url: `${slug}.nairacloud.app`, suggestion: null };
    }
    return { available: true, url: `${slug}.nairacloud.app`, suggestion: null };
  }

  private async requireOwnedProject(
    id: string,
    userId: string,
    workspaceId: string,
  ): Promise<Project> {
    const project = await this.getProject(id, userId, workspaceId);
    if (!project) throw new NotFoundException('That project does not exist.');
    return project;
  }

  private async summarize(project: Project, _withConfig: boolean): Promise<ProjectSummary> {
    const deployments = (await DeploymentModel.find({ projectId: project.id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()) as any[];
    const latest = deployments[0] ?? null;
    const state = latest?.state ?? 'QUEUED';
    const url = state === 'RUNNING' && latest ? (latest.url ?? null) : null;
    return {
      id: project.id,
      name: project.name,
      runtime: project.runtime,
      state,
      url,
      repository: project.repository,
      branch: project.branch,
      targetInstanceId: project.targetInstanceId ?? null,
      updatedAt: project.updatedAt,
      latest: latest as any,
      recent: deployments.map((d: any) => d.state),
    };
  }

  private async createDeployment(
    userId: string,
    workspaceId: string,
    organizationId: string,
    project: Project,
    input: { trigger: string; commitSha: string; commitMessage: string; author: any },
  ): Promise<Deployment> {
    const deployment = await DeploymentModel.create({
      organizationId,
      workspaceId,
      userId,
      projectId: project.id,
      projectName: project.name,
      runtime: project.runtime,
      state: 'QUEUED',
      trigger: input.trigger,
      live: false,
      commit: {
        sha: input.commitSha,
        message: input.commitMessage,
        branch: project.branch,
        author: input.author,
      },
      config: {
        runtimeVersion: null,
        buildCommand: project.config?.buildCommand ?? null,
        startCommand: project.config?.startCommand ?? null,
        port: project.config?.port ?? null,
      },
      url: null,
      instanceId: project.targetInstanceId ?? null,
      previousLiveId: null,
      durationSeconds: null,
    });
    return deployment as unknown as Deployment;
  }
}
