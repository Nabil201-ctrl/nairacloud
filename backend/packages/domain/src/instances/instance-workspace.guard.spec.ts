import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { InstancesService } from './instances.service';
import { InstanceWorkspaceGuard } from './instance-workspace.guard';

function contextFor(request: Record<string, any>) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('InstanceWorkspaceGuard', () => {
  it('checks instance membership in the active workspace', async () => {
    const instances = { assertWorkspaceAccess: jest.fn().mockResolvedValue(undefined) } as unknown as InstancesService;
    const guard = new InstanceWorkspaceGuard(instances);
    await expect(guard.canActivate(contextFor({
      params: { id: 'instance_1' },
      user: { id: 'user_1', role: 'USER', orgId: 'org_1', workspaceId: 'workspace_1' },
    }))).resolves.toBe(true);
    expect(instances.assertWorkspaceAccess).toHaveBeenCalledWith('user_1', 'instance_1', 'USER', 'workspace_1');
  });

  it('fails closed when an organization user has no workspace context', async () => {
    const instances = { assertWorkspaceAccess: jest.fn() } as unknown as InstancesService;
    const guard = new InstanceWorkspaceGuard(instances);
    await expect(guard.canActivate(contextFor({
      params: { id: 'instance_1' },
      user: { id: 'user_1', role: 'USER', orgId: 'org_1' },
    }))).rejects.toBeInstanceOf(ForbiddenException);
    expect(instances.assertWorkspaceAccess).not.toHaveBeenCalled();
  });

  it('skips agent principals but scopes partner principals to the supplied workspace', async () => {
    const instances = { assertWorkspaceAccess: jest.fn().mockResolvedValue(undefined) } as unknown as InstancesService;
    const guard = new InstanceWorkspaceGuard(instances);
    await guard.canActivate(contextFor({
      params: { id: 'instance_1' },
      user: { id: 'agent_1', authMethod: 'agent_key', orgId: 'org_1' },
    }));
    await guard.canActivate(contextFor({
      params: { id: 'instance_1' },
      user: { id: 'partner_1', role: 'PARTNER', authMethod: 'partner_token', orgId: 'partner_1', workspaceId: 'ws_deplogram_1' },
    }));
    expect(instances.assertWorkspaceAccess).toHaveBeenCalledTimes(1);
    expect(instances.assertWorkspaceAccess).toHaveBeenCalledWith('partner_1', 'instance_1', 'PARTNER', 'ws_deplogram_1');
  });

  it('rejects partner instance access without workspace context', async () => {
    const instances = { assertWorkspaceAccess: jest.fn() } as unknown as InstancesService;
    const guard = new InstanceWorkspaceGuard(instances);
    await expect(guard.canActivate(contextFor({
      params: { id: 'instance_1' },
      user: { id: 'partner_1', role: 'PARTNER', authMethod: 'partner_token' },
    }))).rejects.toBeInstanceOf(ForbiddenException);
    expect(instances.assertWorkspaceAccess).not.toHaveBeenCalled();
  });

  it('ignores routes without an instance id', async () => {
    const instances = { assertWorkspaceAccess: jest.fn() } as unknown as InstancesService;
    const guard = new InstanceWorkspaceGuard(instances);
    await expect(guard.canActivate(contextFor({
      params: {},
      user: { id: 'user_1', orgId: 'org_1', workspaceId: 'workspace_1' },
    }))).resolves.toBe(true);
    expect(instances.assertWorkspaceAccess).not.toHaveBeenCalled();
  });
});
