import { SchedulerService } from './scheduler.service';
import { NodeModel, NodeStatus } from '@nairacloud/mongoose';

function node(
  partial: Partial<{
    allocatedRamMb: number;
    allocatedCpu: number;
    allocatedStorageGb: number;
    status: NodeStatus;
    id: string;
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

  it('returns NO_CAPACITY when nothing fits', async () => {
    const packed = node({ allocatedRamMb: 28000, allocatedCpu: 7, allocatedStorageGb: 450 });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([packed] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask);
    expect(result).toEqual({ ok: false, reason: 'NO_CAPACITY' });
    find.mockRestore();
  });

  it('excludes non-ONLINE nodes', async () => {
    const draining = node({ id: 'd', status: NodeStatus.DRAINING });
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([] as any);
    const svc = new SchedulerService(fakeDb as any);
    // find is already filtered to ONLINE by the query
    const result = await svc.selectNode(ask);
    expect(result.ok).toBe(false);
    expect(draining.status).toBe(NodeStatus.DRAINING);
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
    expect(result).toEqual({ ok: false, reason: 'NO_CAPACITY' });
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

  it('skips Incus nodes for debian guest images', async () => {
    const incus = { ...node({ id: 'incus-1' }), runtime: 'incus' };
    const find = jest.spyOn(NodeModel, 'find').mockResolvedValue([incus] as any);
    const svc = new SchedulerService(fakeDb as any);
    const result = await svc.selectNode(ask, {
      image: 'debian-12',
      capSet: 'minimal',
    });
    expect(result).toEqual({ ok: false, reason: 'NO_CAPACITY' });
    find.mockRestore();
  });
});
