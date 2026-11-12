import { MigrationCompatibility, NodeStatus } from '@nairacloud/mongoose';
import { InstanceModel, NodeModel } from '@nairacloud/mongoose';
import { MigrationCompatibilityService } from './compatibility.service';

const MigrationCompatibilityEnum = MigrationCompatibility as Record<string, string>;

function node(
  overrides: Partial<{
    id: string;
    name: string;
    runtime: string;
    allowsContainerization: boolean | null;
    status: string;
    region: string;
  }> = {},
) {
  return {
    id: overrides.id ?? 'n1',
    name: overrides.name ?? 'NODE-01',
    runtime: overrides.runtime ?? 'docker',
    allowsContainerization: overrides.allowsContainerization ?? true,
    status: overrides.status ?? NodeStatus.ONLINE,
    region: overrides.region ?? 'Lagos (LOS-1)',
    purpose: 'public',
  } as any;
}

function instance(overrides: Partial<{ id: string; nodeId: string | null; userId: string }> = {}) {
  return {
    id: overrides.id ?? 'inst-1',
    userId: overrides.userId ?? 'u1',
    nodeId: overrides.nodeId ?? 'n1',
    deletedAt: null,
  } as any;
}

function manifest(needsDocker: boolean) {
  return {
    requirements: { needsDocker },
    applications: [
      {
        id: 'app-1',
        name: 'app',
        kind: 'node',
        rootPath: '/srv/app',
        migratable: true,
        databaseIds: [],
        notes: [],
        requiresPrivileged: false,
        requiresDocker: false,
      },
    ],
    databases: [],
    warnings: [],
  } as any;
}

function makeSvc(selectNode: any) {
  const scheduler = { selectNode: jest.fn(selectNode) };
  return new MigrationCompatibilityService(scheduler as any);
}

describe('MigrationCompatibilityService', () => {
  beforeEach(() => {
    jest.spyOn(InstanceModel, 'findOne');
    jest.spyOn(NodeModel, 'findOne');
  });

  afterEach(() => jest.restoreAllMocks());

  it('approves a Docker workload on a Docker-capable destination node', async () => {
    const svc = makeSvc(() => ({ ok: true, node: node({ allowsContainerization: true }) }));
    (InstanceModel.findOne as any).mockResolvedValue(instance({ nodeId: 'n1' }));
    (NodeModel.findOne as any).mockResolvedValue(node({ allowsContainerization: true }));

    const report = await svc.assess('u1', manifest(true), 'inst-1');
    expect(report.ready).toBe(true);
    expect(report.blockers).toEqual([]);
  });

  it('rejects a Docker workload on a non-Docker destination node', async () => {
    const svc = makeSvc(() => ({ ok: true, node: node({ allowsContainerization: false }) }));
    (InstanceModel.findOne as any).mockResolvedValue(instance({ nodeId: 'n1' }));
    (NodeModel.findOne as any).mockResolvedValue(node({ allowsContainerization: false }));

    const report = await svc.assess('u1', manifest(true), 'inst-1');
    expect(report.ready).toBe(false);
    expect(report.blockers.some((b) => b.includes('Docker workloads'))).toBe(true);
  });

  it('rejects a Docker workload on an Incus destination node', async () => {
    const svc = makeSvc(() => ({ ok: true, node: node({ runtime: 'incus' }) }));
    (InstanceModel.findOne as any).mockResolvedValue(instance({ nodeId: 'n1' }));
    (NodeModel.findOne as any).mockResolvedValue(node({ runtime: 'incus' }));

    const report = await svc.assess('u1', manifest(true), 'inst-1');
    expect(report.ready).toBe(false);
    expect(report.blockers.some((b) => b.includes('Incus'))).toBe(true);
  });

  it('approves a minimal workload on a non-Docker node', async () => {
    const svc = makeSvc(() => ({ ok: true, node: node({ allowsContainerization: false }) }));
    (InstanceModel.findOne as any).mockResolvedValue(instance({ nodeId: 'n1' }));
    (NodeModel.findOne as any).mockResolvedValue(node({ allowsContainerization: false }));

    const report = await svc.assess('u1', manifest(false), 'inst-1');
    expect(report.ready).toBe(true);
  });

  it('reports a blocker when no destination node is available', async () => {
    const svc = makeSvc(() => ({ ok: false, detail: 'pool exhausted' }));
    const report = await svc.assess('u1', manifest(false));
    expect(report.ready).toBe(false);
    expect(report.blockers.some((b) => b.includes('No destination node'))).toBe(true);
  });

  it("forbids assessing another user's destination instance", async () => {
    const svc = makeSvc(() => ({ ok: true, node: node() }));
    (InstanceModel.findOne as any).mockResolvedValue(instance({ userId: 'other' }));
    await expect(svc.assess('u1', manifest(false), 'inst-1')).rejects.toMatchObject({
      code: 'MIGRATION_DESTINATION_FORBIDDEN',
    });
  });
});
