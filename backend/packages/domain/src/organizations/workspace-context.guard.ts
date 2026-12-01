import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@nairacloud/common';
import { AppError } from '@nairacloud/common';
import { OrganizationsService } from './organizations.service';

type WorkspaceAwareRequest = {
  user?: AuthenticatedUser;
  headers: Record<string, string | string[] | undefined>;
  workspaceId?: string;
  organizationId?: string;
  workspace?: Awaited<ReturnType<OrganizationsService['resolveWorkspaceContext']>>;
};

@Injectable()
export class WorkspaceContextGuard implements CanActivate {
  constructor(private readonly organizations: OrganizationsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WorkspaceAwareRequest>();
    const user = request.user;
    if (!user?.id || !user.orgId || user.authMethod === 'agent_key') return true;

    // Partner tokens are server-to-server credentials. Deplogram supplies its
    // authenticated workspace ID; never accept this context from browser auth.
    if (user.authMethod === 'partner_token') {
      const partnerWorkspaceId = request.headers['x-nairacloud-workspace-id'];
      if (Array.isArray(partnerWorkspaceId)) {
        throw new AppError('INVALID_WORKSPACE_CONTEXT', 'Only one X-NairaCloud-Workspace-Id may be supplied', 400);
      }
      if (partnerWorkspaceId === undefined) return true;
      if (typeof partnerWorkspaceId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(partnerWorkspaceId.trim())) {
        throw new AppError('INVALID_WORKSPACE_CONTEXT', 'X-NairaCloud-Workspace-Id is invalid', 400);
      }
      const normalizedWorkspaceId = partnerWorkspaceId.trim();
      request.workspaceId = normalizedWorkspaceId;
      request.organizationId = user.orgId;
      (user as AuthenticatedUser & { workspaceId?: string }).workspaceId = normalizedWorkspaceId;
      return true;
    }

    const rawWorkspaceId = request.headers['x-workspace-id'];
    if (Array.isArray(rawWorkspaceId)) {
      throw new AppError('INVALID_WORKSPACE_CONTEXT', 'Only one X-Workspace-Id may be supplied', 400);
    }

    const workspace = await this.organizations.resolveWorkspaceContext(
      user.id,
      user.orgId,
      rawWorkspaceId,
    );
    request.workspace = workspace;
    request.workspaceId = workspace.id;
    request.organizationId = workspace.organizationId;
    (user as AuthenticatedUser & { workspaceId?: string }).workspaceId = workspace.id;
    return true;
  }
}
