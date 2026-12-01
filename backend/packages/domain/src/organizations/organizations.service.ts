import { Injectable } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import {
  OrgMemberRole,
  OrganizationMemberModel,
  OrganizationModel,
  WorkspaceModel,
  InstanceModel,
} from '@nairacloud/mongoose';

type WorkspaceRecord = {
  _id: unknown;
  organizationId: string;
  name: string;
  slug: string;
  createdBy: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class OrganizationsService {
  async listForUser(userId: string) {
    const memberships = await OrganizationMemberModel.find({ userId }).sort({ createdAt: 1 }).lean();
    const organizationIds = memberships.map((membership) => membership.organizationId);
    const organizations = await OrganizationModel.find({ _id: { $in: organizationIds } }).lean();
    const byId = new Map(organizations.map((organization) => [String(organization._id), organization]));

    return memberships.flatMap((membership) => {
      const organization = byId.get(membership.organizationId);
      if (!organization) return [];
      return [{
        id: String(organization._id),
        name: organization.name,
        ownerId: organization.ownerId,
        role: membership.role,
        createdAt: organization.createdAt,
      }];
    });
  }

  async listWorkspaces(userId: string, organizationId: string) {
    await this.assertMember(userId, organizationId);
    await this.ensureDefaultWorkspace(userId, organizationId);
    const workspaces = await WorkspaceModel.find({ organizationId })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean();
    return workspaces.map((workspace) => this.serializeWorkspace(workspace as unknown as WorkspaceRecord));
  }

  async createWorkspace(userId: string, organizationId: string, name: string) {
    await this.assertOwner(userId, organizationId);
    const normalizedName = name.trim();
    const slug = this.slugify(normalizedName);
    if (!slug) throw new AppError('VALIDATION_ERROR', 'Workspace name must contain letters or numbers', 400);
    const existing = await WorkspaceModel.findOne({ organizationId, slug }).lean();
    if (existing) throw new AppError('WORKSPACE_EXISTS', 'A workspace with that name already exists', 409);

    const workspace = await WorkspaceModel.create({
      organizationId,
      name: normalizedName,
      slug,
      createdBy: userId,
      isDefault: false,
    });
    return this.serializeWorkspace(workspace.toObject() as unknown as WorkspaceRecord);
  }

  async renameWorkspace(userId: string, workspaceId: string, name: string) {
    const workspace = (await WorkspaceModel.findOne({ _id: workspaceId }).lean()) as any;
    if (!workspace) throw new AppError('NOT_FOUND', 'Workspace not found', 404);
    await this.assertOwner(userId, workspace.organizationId);
    const normalizedName = name.trim();
    const slug = this.slugify(normalizedName);
    if (!slug) throw new AppError('VALIDATION_ERROR', 'Workspace name must contain letters or numbers', 400);
    const collision = await WorkspaceModel.findOne({
      organizationId: workspace.organizationId,
      slug,
      _id: { $ne: workspaceId },
    }).lean();
    if (collision) throw new AppError('WORKSPACE_EXISTS', 'A workspace with that name already exists', 409);

    const updated = await WorkspaceModel.findOneAndUpdate(
      { _id: workspaceId, organizationId: workspace.organizationId },
      { $set: { name: normalizedName, slug, updatedAt: new Date() } },
      { new: true },
    ).lean();
    if (!updated) throw new AppError('NOT_FOUND', 'Workspace not found', 404);
    return this.serializeWorkspace(updated as unknown as WorkspaceRecord);
  }

  async resolveWorkspaceContext(userId: string, organizationId: string, requestedWorkspaceId?: string) {
    await this.assertMember(userId, organizationId);
    await this.ensureDefaultWorkspace(userId, organizationId);
    if (requestedWorkspaceId) {
      const workspace = (await WorkspaceModel.findOne({
        _id: requestedWorkspaceId,
        organizationId,
      }).lean()) as any;
      if (!workspace) throw new AppError('WORKSPACE_FORBIDDEN', 'Workspace is not part of your active organization', 403);
      return this.serializeWorkspace(workspace as unknown as WorkspaceRecord);
    }
    await this.ensureDefaultWorkspace(userId, organizationId);
    const workspace = (await WorkspaceModel.findOne({ organizationId, isDefault: true }).lean()) as any;
    if (!workspace) throw new AppError('WORKSPACE_NOT_FOUND', 'Default workspace could not be resolved', 404);
    return this.serializeWorkspace(workspace as unknown as WorkspaceRecord);
  }

  async getWorkspaceForUser(userId: string, workspaceId: string) {
    const workspace = (await WorkspaceModel.findOne({ _id: workspaceId }).lean()) as any;
    if (!workspace) throw new AppError('NOT_FOUND', 'Workspace not found', 404);
    await this.assertMember(userId, workspace.organizationId);
    return this.serializeWorkspace(workspace as unknown as WorkspaceRecord);
  }

  private async ensureDefaultWorkspace(userId: string, organizationId: string) {
    const existing = (await WorkspaceModel.findOne({ organizationId, isDefault: true }).lean()) as any;
    if (existing) {
      await InstanceModel.updateMany(
        { organizationId, workspaceId: { $exists: false } },
        { $set: { workspaceId: String(existing._id) } },
      );
      return existing;
    }
    const organization = (await OrganizationModel.findOne({ _id: organizationId }).lean()) as any;
    if (!organization) throw new AppError('NOT_FOUND', 'Organization not found', 404);
    const baseName = organization.name?.trim() || 'Default';
    const name = baseName.toLowerCase().includes('workspace') ? baseName : `${baseName} workspace`;
    const slug = `default-${this.slugify(baseName) || 'workspace'}`;
    try {
      const created = await WorkspaceModel.create({
        organizationId,
        name,
        slug,
        createdBy: organization.ownerId || userId,
        isDefault: true,
      });
      await InstanceModel.updateMany(
        { organizationId, workspaceId: { $exists: false } },
        { $set: { workspaceId: String(created._id) } },
      );
      return created;
    } catch {
      // A concurrent request may have created the default workspace first.
      const raced = await WorkspaceModel.findOne({ organizationId, isDefault: true }).lean();
      if (raced) return raced;
      throw new AppError('WORKSPACE_CREATE_FAILED', 'Could not initialize the default workspace', 500);
    }
  }

  private async assertMember(userId: string, organizationId: string) {
    const membership = (await OrganizationMemberModel.findOne({ userId, organizationId }).lean()) as any;
    if (!membership) throw new AppError('FORBIDDEN', 'You are not a member of this organization', 403);
    return membership;
  }

  private async assertOwner(userId: string, organizationId: string) {
    const membership = await this.assertMember(userId, organizationId);
    if (membership.role !== OrgMemberRole.owner) {
      throw new AppError('FORBIDDEN', 'Only organization owners can manage workspaces', 403);
    }
    return membership;
  }

  private slugify(value: string) {
    return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  }

  private serializeWorkspace(workspace: WorkspaceRecord) {
    return {
      id: String(workspace._id),
      organizationId: workspace.organizationId,
      name: workspace.name,
      slug: workspace.slug,
      createdBy: workspace.createdBy,
      isDefault: workspace.isDefault,
      createdAt: workspace.createdAt,
      updatedAt: workspace.updatedAt,
    };
  }
}
