import { createHash } from 'node:crypto';
import type { AuthenticatedUser } from '@nairacloud/common';
import { DeploymentModel, InstanceModel, ProjectModel } from '@nairacloud/mongoose';
import type { ReleaseDeploymentsService } from '../builds/release-deployments.service';
import { ProjectsController } from '../projects/projects.controller';
import { ProjectsService } from '../projects/projects.service';
import { DeploymentsController } from './deployments.controller';
import { DeploymentsService } from './deployments.service';

const sha = 'a'.repeat(40);
const archive = Buffer.from('public repository archive');
const user = {
  id: 'account-1', orgId: 'org-1', workspaceId: 'workspace-1',
} as AuthenticatedUser & { workspaceId: string };

afterEach(() => jest.restoreAllMocks());

it('creates and redeploys a pinned release through the dashboard controllers', async () => {
  const request = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
    String(url).startsWith('https://api.github.com/')
      ? Response.json({ sha, commit: { message: 'Ship the canary', author: { name: 'Author' } } })
      : new Response(archive),
  );
  const target = jest.spyOn(InstanceModel, 'findOne').mockReturnValue({
    select: () => ({ lean: async () => ({ _id: 'guest-1', hostname: 'guest', rootPasswordEnc: 'stored', sshPort: 10022 }) }),
  } as never);
  const projects = new Map<string, Record<string, unknown>>();
  const rows = new Map<string, Record<string, unknown>>();
  const createRow = (store: typeof rows, values: unknown, id: string) => {
    const row = { state: 'QUEUED', live: false, ...values as object, _id: id, createdAt: new Date(), updatedAt: new Date() };
    store.set(id, row);
    return { ...row, toObject: () => row };
  };
  jest.spyOn(ProjectModel, 'findOne').mockImplementation((filter) => ({
    lean: async () => projects.get(String((filter as { _id?: string } | undefined)?._id)) ?? null,
  }) as never);
  jest.spyOn(ProjectModel, 'create').mockImplementation(async (values) => createRow(projects, values, 'project-1') as never);
  jest.spyOn(DeploymentModel, 'create').mockImplementation(async (values) => createRow(rows, values, `deploy-${rows.size + 1}`) as never);
  jest.spyOn(DeploymentModel, 'findOne').mockImplementation((filter) => ({
    lean: async () => rows.get(String((filter as { _id?: string } | undefined)?._id)) ?? null,
  }) as never);

  const submitForAccount = jest.fn().mockResolvedValue({});
  const getForAccount = jest.fn().mockResolvedValue(null);
  const service = new DeploymentsService({ submitForAccount, getForAccount } as unknown as ReleaseDeploymentsService);
  const projectsController = new ProjectsController(new ProjectsService(service));
  const deployController = new DeploymentsController(service);

  const result = await projectsController.create(user, {
    name: 'Canary', repository: 'https://github.com/acme/canary', branch: 'main', runtime: 'static',
    targetInstanceId: 'guest-1', config: {},
  });
  expect(result).toMatchObject({
    project: { id: 'project-1', targetInstanceId: 'guest-1', env: [], envCount: 0 },
    deployment: { id: 'deploy-1', state: 'QUEUED', live: false, commit: { sha }, url: null },
  });
  expect(target).toHaveBeenCalledWith(expect.objectContaining({
    userId: 'account-1', organizationId: 'org-1', partnerId: null,
  }));
  expect(submitForAccount).toHaveBeenCalledWith('account-1', expect.objectContaining({
    deploymentId: 'deploy-1',
    instanceId: 'guest-1',
    sha256: createHash('sha256').update(archive).digest('hex'),
    stripTopLevel: true,
  }));
  expect(await deployController.redeploy(user, 'deploy-1', {})).toMatchObject({
    id: 'deploy-2', commit: { sha }, trigger: 'redeploy',
  });
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    'https://api.github.com/repos/acme/canary/commits/main',
    `https://codeload.github.com/acme/canary/tar.gz/${sha}`,
    `https://codeload.github.com/acme/canary/tar.gz/${sha}`,
  ]);

  getForAccount.mockResolvedValue({
    status: 'ACTIVE', isActive: true, url: 'https://canary-guest.nairacloud.xyz',
    updatedAt: new Date(), events: [],
  });
  expect(await deployController.get(user, 'deploy-2')).toMatchObject({
    state: 'RUNNING', live: true, url: 'https://canary-guest.nairacloud.xyz',
  });
});
