import { SchedulerService } from './scheduler.service';
import { NodeModel, NodeStatus } from '@nairacloud/mongoose';

function node(
  partial: Partial<{
    allocatedRamMb: number;
    allocatedCpu: number;
    allocatedStorageGb: number;
    status: NodeStatus;
    id: string;
    isPrivate: boolean;
    privateAllowUserIds: string[];
  }>,
) {
  return {
    id: partial.id ?? 'n1',
    name: 'NODE-01',
    provider: 'interserver',
    region: 'us-east',
    hostname: null,
    agentVersion: null,
    totalCpu: 8,
    totalRamMb: 32768,
    totalStorageGb: 500,
    reservedCpu: 1,
    reservedRamMb: 4096,
    reservedStorageGb: 50,
    allocatedCpu: partial.allocatedCpu ?? 0,
    allocatedRamMb: partial.allocatedRamMb ?? 0,
    allocatedStorageGb: partial.allocatedStorageGb ?? 0,
    status: partial.status ?? NodeStatus.ONLINE,
    isPrivate: partial.isPrivate ?? false,
    privateAllowUserIds: partial.privateAllowUserIds,
    lastHeartbeatAt: null,
    lastHeartbeatMeta: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as any;
}

describe('SchedulerService', () => {
  const ask = { cpu: 1, ramMb: 2048, storageGb: 40 };

  const fakeDb = { runCommandRaw: jest.fn() };

  it('picks the node with the most remaining RAM after allocation', async () => {
    const a = node({ id: 'a', allocatedRamMb: 8000 });
    const b = node({ id: 'b', allocatedRamMb: 2000 });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([a, b] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('b');
    find.mockRestore();
  });

  it('returns NO_CAPACITY, with an operator detail, when nothing fits', async () => {
    const packed = node({ allocatedRamMb: 28000, allocatedCpu: 7, allocatedStorageGb: 450 });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([packed] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('NO_CAPACITY');
      // The operator-facing detail must say who is full and by how much.
      expect(result.detail).toContain('NODE-01');
      expect(result.skipped).toEqual([]);
    }
    find.mockRestore();
  });

  it('reports NO_ONLINE_NODES when the query returns nothing', async () => {
    const draining = node({ id: 'd', status: NodeStatus.DRAINING });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([] as any);
    const svc = new SchedulerService(fakeDb as any);
    // find is already filtered to ONLINE by the query
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('NO_ONLINE_NODES');
    expect(draining.status).toBe(NodeStatus.DRAINING);
    find.mockRestore();
  });

  it('treats an ONLINE node with a dead heartbeat as offline', async () => {
    const dead = { ...node({ id: 'dead-1' }), lastHeartbeatAt: new Date(Date.now() - 10 * 60_000) };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([dead] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('NO_ONLINE_NODES');
      expect(result.skipped).toEqual([{ nodeId: 'dead-1', name: 'NODE-01', reason: 'offline' }]);
    }
    find.mockRestore();
  });

  it('treats an ONLINE node with a stale heartbeat as degraded and unavailable', async () => {
    const stale = {
      ...node({ id: 'stale-1' }),
      lastHeartbeatAt: new Date(Date.now() - 2 * 60_000),
    };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([stale] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('NO_ONLINE_NODES');
      expect(result.skipped).toEqual([{ nodeId: 'stale-1', name: 'NODE-01', reason: 'degraded' }]);
    }
    find.mockRestore();
  });

  it('skips stored OFFLINE nodes and still places on an ONLINE node', async () => {
    const offline = node({ id: 'off-1', status: NodeStatus.OFFLINE });
    const online = { ...node({ id: 'on-1' }), lastHeartbeatAt: new Date() };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([offline, online] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('on-1');
    find.mockRestore();
  });

  it('still places on an ONLINE node with a fresh heartbeat', async () => {
    const alive = { ...node({ id: 'alive-1' }), lastHeartbeatAt: new Date() };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([alive] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(true);
    find.mockRestore();
  });

  it('skips Incus nodes for DinD (capSet=docker) plans', async () => {
    const incus = { ...node({ id: 'incus-1' }), runtime: 'incus' };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([incus] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, {
      image: 'ubuntu-22.04',
      capSet: 'docker',
    });
    expect(result.ok).toBe(false);
    // Not a capacity problem: no node we may use can run this profile at all.
    if (!result.ok) expect(result.reason).toBe('RUNTIME_INCOMPATIBLE');
    find.mockRestore();
  });

  it('places Ubuntu LTS minimal plans on Incus nodes', async () => {
    const incus = { ...node({ id: 'incus-1' }), runtime: 'incus' };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([incus] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, {
      image: 'ubuntu-24.04',
      capSet: 'minimal',
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('incus-1');
    find.mockRestore();
  });

  it('pins docker (DinD) plans to dedicated Docker-pool nodes only', async () => {
    const shared = node({ id: 'shared-1' });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([shared] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { capSet: 'docker' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('RUNTIME_INCOMPATIBLE');
      expect(result.skipped).toEqual([
        { nodeId: 'shared-1', name: 'NODE-01', reason: 'pool-mismatch' },
      ]);
    }
    find.mockRestore();
  });

  it('pins full (privileged) plans to dedicated Docker-pool nodes only', async () => {
    const shared = node({ id: 'shared-1' });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([shared] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { capSet: 'full' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('RUNTIME_INCOMPATIBLE');
    find.mockRestore();
  });

  it('places docker plans on dedicated nodes (legacy unset flag)', async () => {
    const dedicated = { ...node({ id: 'ded-1' }), purpose: 'dedicated' };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([dedicated] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { capSet: 'docker' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('ded-1');
    find.mockRestore();
  });

  it('rejects elevated Docker plans on shared Docker-pool nodes', async () => {
    const dockerPool = {
      ...node({ id: 'dind-1' }),
      purpose: 'public',
      allowsContainerization: true,
    };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([dockerPool] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { capSet: 'docker' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('RUNTIME_INCOMPATIBLE');
      expect(result.skipped).toEqual([
        { nodeId: 'dind-1', name: 'NODE-01', reason: 'pool-mismatch' },
      ]);
    }
    find.mockRestore();
  });

  it('allows minimal workloads on shared Docker-pool nodes', async () => {
    const dockerPool = {
      ...node({ id: 'dind-1' }),
      purpose: 'public',
      allowsContainerization: true,
    };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([dockerPool] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { capSet: 'minimal' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('dind-1');
    find.mockRestore();
  });

  it('places Docker plans on explicitly dedicated Docker-pool nodes', async () => {
    const dedicated = {
      ...node({ id: 'ded-dind-1' }),
      purpose: 'dedicated',
      allowsContainerization: true,
    };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([dedicated] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { capSet: 'docker' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('ded-dind-1');
    find.mockRestore();
  });

  it('skips Incus nodes for debian guest images', async () => {
    const incus = { ...node({ id: 'incus-1' }), runtime: 'incus' };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([incus] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, {
      image: 'debian-12',
      capSet: 'minimal',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('RUNTIME_INCOMPATIBLE');
    find.mockRestore();
  });

  it('reports NOT_ALLOWLISTED — dead capacity — when the only node is private with an empty allowlist', async () => {
    const priv = node({ id: 'priv-1', isPrivate: true, privateAllowUserIds: [] });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([priv] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { userId: 'user-1' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      // Must NOT be reported as NO_CAPACITY: adding hardware would not help.
      expect(result.reason).toBe('NOT_ALLOWLISTED');
      expect(result.detail).toContain('EMPTY privateAllowUserIds');
      expect(result.skipped).toEqual([
        { nodeId: 'priv-1', name: 'NODE-01', reason: 'not-allowlisted' },
      ]);
    }
    find.mockRestore();
  });

  it('reports NOT_ALLOWLISTED when the caller simply is not on the allowlist', async () => {
    const priv = node({ id: 'priv-1', isPrivate: true, privateAllowUserIds: ['someone-else'] });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([priv] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { userId: 'user-1' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('NOT_ALLOWLISTED');
    find.mockRestore();
  });

  it('reports NOT_ALLOWLISTED when no userId is supplied at all', async () => {
    const priv = node({ id: 'priv-1', isPrivate: true, privateAllowUserIds: ['user-1'] });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([priv] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('NOT_ALLOWLISTED');
    find.mockRestore();
  });

  it('schedules onto a private node the caller is allowlisted on', async () => {
    const priv = node({ id: 'priv-1', isPrivate: true, privateAllowUserIds: ['user-1'] });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([priv] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, { userId: 'user-1' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.node.id).toBe('priv-1');
    find.mockRestore();
  });

  it('reports NO_ELIGIBLE_NODES when the skips are for different reasons', async () => {
    const priv = node({ id: 'priv-1', isPrivate: true, privateAllowUserIds: [] });
    const incus = { ...node({ id: 'incus-1' }), runtime: 'incus' };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([priv, incus] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, {
      userId: 'user-1',
      image: 'ubuntu-22.04',
      capSet: 'docker',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('NO_ELIGIBLE_NODES');
    find.mockRestore();
  });
});
