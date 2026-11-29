import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { InstancesService } from './instances.service';

/**
 * Every /instances/:id route is workspace-bound, including routes that mutate
 * lifecycle state, ports, domains, billing metadata, recovery, or credentials.
 * Agent and partner principals without a customer workspace retain their
 * existing authentication path; workspace-backed users fail closed.
 */
@Injectable()
export class InstanceWorkspaceGuard implements CanActivate {
  constructor(private readonly instances: InstancesService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      params?: { id?: string };
      user?: {
        id?: string;
        role?: string;
        workspaceId?: string;
        authMethod?: string;
        orgId?: string;
      };
    }>();
    const id = request.params?.id;
    const user = request.user;
    if (!id || !user?.id) return true;

    // Node agents use their dedicated HMAC identity. Partner tokens must also
    // carry the Deplogram workspace resolved by its authenticated session.
    if (user.authMethod === 'agent_key') return true;
    if (user.authMethod === 'partner_token' || user.role === 'PARTNER') {
      if (!user.workspaceId) throw new ForbiddenException('Partner workspace context is required');
      await this.instances.assertWorkspaceAccess(user.id, id, user.role, user.workspaceId);
      return true;
    }
    if (!user.workspaceId) {
      if (user.orgId) throw new ForbiddenException('Workspace context is required for instance access');
      return true;
    }

    await this.instances.assertWorkspaceAccess(user.id, id, user.role, user.workspaceId);
    return true;
  }
}
