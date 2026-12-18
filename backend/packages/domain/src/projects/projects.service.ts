import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import {
  ProjectModel,
  type Project,
  type Deployment,
} from '@nairacloud/mongoose';
import { DeploymentsService } from '../deployments/deployments.service';
import { githubRepository } from '../deployments/github-source';

type ProjectRow = Omit<Project, 'id'> & { _id: string };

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
  config: Project['config'];
  env: Project['env'];
  envCount: number;
  latest: Deployment | null;
  recent: string[];
};

@Injectable()
export class ProjectsService {
  constructor(private readonly deployments: DeploymentsService) {}
  async listProjects(userId: string, workspaceId: string): Promise<ProjectSummary[]> {
    const projects = await ProjectModel.find({ userId, workspaceId })
      .sort({ updatedAt: -1 })
      .lean<ProjectRow[]>();
    const summaries: ProjectSummary[] = [];
    for (const project of projects) {
      summaries.push(await this.summarize({ ...project, id: String(project._id) } as Project));
    }
    return summaries;
  }

  async getProject(id: string, userId: string, workspaceId: string): Promise<Project | null> {
    const project = await ProjectModel.findOne({ _id: id, userId, workspaceId }).lean<ProjectRow | null>();
    if (!project) return null;
    return { ...project, id: String(project._id) } as Project;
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

    const repository = githubRepository(input.repository);
    const targetInstanceId = input.targetInstanceId;
    await this.deployments.requireTarget({ userId, workspaceId, organizationId, targetInstanceId });

    const project = await ProjectModel.create({
      organizationId,
      workspaceId,
      userId,
      name: input.name.trim(),
      slug,
      repository,
      branch: input.branch,
      runtime: input.runtime ?? 'nextjs',
      config: input.config ?? { buildCommand: null, startCommand: null, port: null, rootDirectory: null },
      env: input.env ?? [],
      targetInstanceId,
      pendingPlanId: null,
      pendingImage: null,
      status: 'ACTIVE',
    });
    const projectDoc = { ...project.toObject(), id: String(project._id) } as Project;
    let deployment: Deployment;
    try {
      deployment = await this.deployments.start(projectDoc);
    } catch (error) {
      // Source validation failed before submission. Leave the name available for a corrected request.
      await ProjectModel.deleteOne({ _id: projectDoc.id, userId, workspaceId });
      throw error;
    }
    return { project: this.toSummary(projectDoc, [deployment]), deployment };
  }

  async deployProject(id: string, userId: string, workspaceId: string, targetInstanceId?: string) {
    const project = await this.requireOwnedProject(id, userId, workspaceId);
    if (targetInstanceId && project.targetInstanceId !== targetInstanceId) {
      if (project.targetInstanceId) {
        throw new ConflictException('This project already has a deployment target.');
      }
      await this.deployments.requireTarget({ ...project, targetInstanceId });
      const bound = await ProjectModel.updateOne(
        { _id: id, userId, workspaceId, targetInstanceId: null },
        { $set: { targetInstanceId, updatedAt: new Date() } },
      );
      if (!bound.matchedCount) {
        throw new ConflictException('The project was updated. Refresh it before deploying.');
      }
      project.targetInstanceId = targetInstanceId;
    }
    return this.deployments.start(project, { trigger: 'manual' });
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
    ).lean<ProjectRow | null>();
    if (!updated) return null;
    return { ...updated, id: String(updated._id) } as Project;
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
    const project = await ProjectModel.findOne({ _id: id, userId, workspaceId }).lean<ProjectRow | null>();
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
      return { available: false, url: slug, suggestion: null };
    }
    return { available: true, url: slug, suggestion: null };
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

  async summarize(project: Project): Promise<ProjectSummary> {
    return this.toSummary(project, await this.deployments.listDeployments(project.userId, project.workspaceId, project.id));
  }

  private toSummary(project: Project, deployments: Deployment[]): ProjectSummary {
    const latest = deployments[0] ?? null;
    const env = project.env ?? [];
    return {
      id: project.id,
      name: project.name,
      runtime: project.runtime,
      state: latest?.state ?? 'QUEUED',
      url: deployments.find((deployment) => deployment.live)?.url ?? null,
      repository: project.repository,
      branch: project.branch,
      targetInstanceId: project.targetInstanceId ?? null,
      updatedAt: project.updatedAt,
      config: {
        buildCommand: project.config?.buildCommand ?? null,
        startCommand: project.config?.startCommand ?? null,
        port: project.config?.port ?? null,
        rootDirectory: project.config?.rootDirectory ?? null,
      },
      env,
      envCount: env.length,
      latest,
      recent: deployments.slice(0, 10).map((deployment) => deployment.state),
    };
  }
}
