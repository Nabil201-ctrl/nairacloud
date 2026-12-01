import type { ExecutionContext } from '@nestjs/common';
import { AppError } from '@nairacloud/common';
import { OrganizationsService } from './organizations.service';
import { WorkspaceContextGuard } from './workspace-context.guard';

type TestRequest = {
  user: { id: string; orgId: string; authMethod: string };
  headers: Record<string, string | string[] | undefined>;
  workspaceId?: string;
  organizationId?: string;
};

function contextFor(request: Record<string, any>) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('WorkspaceContextGuard', () => {
  const workspace = {
    id: 'w_default',
    organizationId: 'org_1',
    name: 'Default',
    slug: 'default',
    createdBy: 'user_1',
    isDefault: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  it('resolves the default workspace for an authenticated user', async () => {
    const organizations = {
      resolveWorkspaceContext: jest.fn().mockResolvedValue(workspace),
    } as unknown as OrganizationsService;
    const guard = new WorkspaceContextGuard(organizations);
    const request: TestRequest = {
      user: { id: 'user_1', orgId: 'org_1', authMethod: 'jwt' },
      headers: {},
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(organizations.resolveWorkspaceContext).toHaveBeenCalledWith('user_1', 'org_1', undefined);
    expect(request.workspaceId).toBe('w_default');
    expect(request.organizationId).toBe('org_1');
  });

  it('validates the selected workspace header through the organization service', async () => {
    const organizations = {
      resolveWorkspaceContext: jest.fn().mockResolvedValue(workspace),
    } as unknown as OrganizationsService;
    const guard = new WorkspaceContextGuard(organizations);
    const request = {
      user: { id: 'user_1', orgId: 'org_1', authMethod: 'jwt' },
      headers: { 'x-workspace-id': 'w_default' },
    };

    await guard.canActivate(contextFor(request));
    expect(organizations.resolveWorkspaceContext).toHaveBeenCalledWith('user_1', 'org_1', 'w_default');
  });

  it('accepts a trusted partner workspace header without resolving a customer organization', async () => {
    const organizations = {
      resolveWorkspaceContext: jest.fn(),
    } as unknown as OrganizationsService;
    const guard = new WorkspaceContextGuard(organizations);

    const partnerRequest: TestRequest = {
      user: { id: 'partner_1', orgId: 'partner_1', authMethod: 'partner_token' },
      headers: { 'x-nairacloud-workspace-id': 'ws_deplogram_1' },
    };
    await guard.canActivate(contextFor(partnerRequest));
    expect(partnerRequest.workspaceId).toBe('ws_deplogram_1');
    expect(partnerRequest.organizationId).toBe('partner_1');
    await expect(guard.canActivate(contextFor({
      user: { id: 'partner_1', orgId: 'partner_1', authMethod: 'partner_token' },
      headers: {},
    }))).resolves.toBe(true);
    await guard.canActivate(contextFor({
      user: { id: 'agent_1', orgId: 'org_1', authMethod: 'agent_key' },
      headers: {},
    }));

    expect(organizations.resolveWorkspaceContext).not.toHaveBeenCalled();
  });

  it('rejects duplicate workspace context headers', async () => {
    const organizations = {
      resolveWorkspaceContext: jest.fn(),
    } as unknown as OrganizationsService;
    const guard = new WorkspaceContextGuard(organizations);
    const request = {
      user: { id: 'user_1', orgId: 'org_1', authMethod: 'jwt' },
      headers: { 'x-workspace-id': ['w_1', 'w_2'] },
    };

    await expect(guard.canActivate(contextFor(request))).rejects.toBeInstanceOf(AppError);
    expect(organizations.resolveWorkspaceContext).not.toHaveBeenCalled();
  });
});
