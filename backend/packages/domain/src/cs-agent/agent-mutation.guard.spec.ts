import { AgentMutationGuard } from './agent-mutation.guard';
import { AppError, type AuthenticatedUser } from '@nairacloud/common';

function ctx(method: string, path: string, user?: Partial<AuthenticatedUser>) {
  const req = {
    method,
    originalUrl: path,
    url: path,
    path,
    user: user as AuthenticatedUser | undefined,
  };
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as any;
}

describe('AgentMutationGuard', () => {
  const guard = new AgentMutationGuard();

  it('allows non-agent callers', () => {
    expect(guard.canActivate(ctx('POST', '/v1/instances', { authMethod: 'jwt' }))).toBe(true);
  });

  it('allows agent GET', () => {
    expect(
      guard.canActivate(ctx('GET', '/v1/instances', { authMethod: 'agent_key' })),
    ).toBe(true);
  });

  it('allows agent support ticket create', () => {
    expect(
      guard.canActivate(ctx('POST', '/v1/support', { authMethod: 'agent_key' })),
    ).toBe(true);
  });

  it('blocks agent instance start', () => {
    expect(() =>
      guard.canActivate(ctx('POST', '/v1/instances/abc/start', { authMethod: 'agent_key' })),
    ).toThrow(AppError);
  });
});
