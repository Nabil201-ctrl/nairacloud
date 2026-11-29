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
    if (!user?.id || !user.orgId || user.authMethod === 'partner_token' || user.authMethod === 'agent_key') return true;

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
