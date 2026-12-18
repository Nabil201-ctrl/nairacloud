import { InstanceModel, InstanceStatus, NodeModel, PlanModel, SshKeyModel, UserModel } from '@nairacloud/mongoose';
import { ProvisioningService } from './provisioning.service';

describe('provisioning claims', () => {
  afterEach(() => jest.restoreAllMocks());

  function fixture() {
    const scheduler = {
      selectNode: jest.fn().mockResolvedValue({ ok: true, node: { id: 'node' } }),
      reserveCapacity: jest.fn().mockResolvedValue(true),
      releaseCapacity: jest.fn().mockResolvedValue(undefined),
    };
    const adapters = { forNode: jest.fn() };
    const realtime = { instanceStatus: jest.fn(), provisioningProgress: jest.fn() };
    const service = new ProvisioningService(
      scheduler as never, adapters as never, {} as never, realtime as never,
      {} as never, {} as never, {} as never,
    );
    return { scheduler, service, realtime, adapters };
  }

  it('skips duplicate jobs for a running instance before touching the scheduler', async () => {
    const { scheduler, service } = fixture();
    jest.spyOn(InstanceModel, 'findOne').mockResolvedValue({ status: InstanceStatus.RUNNING } as never);
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(SshKeyModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(UserModel, 'findOne').mockResolvedValue(null);

    await expect(service.provision('room')).resolves.toBeUndefined();
    expect(scheduler.selectNode).not.toHaveBeenCalled();
    expect(scheduler.reserveCapacity).not.toHaveBeenCalled();
  });

  it('releases only its own reservation when another worker claims a different node', async () => {
    const { scheduler, service, realtime, adapters } = fixture();
    jest.spyOn(InstanceModel, 'findOne')
      .mockResolvedValueOnce({
        id: 'room', status: InstanceStatus.CREATING, planId: 'plan', userId: 'owner',
      } as never)
      .mockReturnValueOnce({
        select: async () => ({ status: InstanceStatus.BOOTING, nodeId: 'other-node', updatedAt: new Date() }),
      } as never);
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({ priceNgn: 0, cpu: 1, ramMb: 512, storageGb: 8 } as never);
    jest.spyOn(SshKeyModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(UserModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(NodeModel, 'findOne').mockResolvedValue({ id: 'node' } as never);
    jest.spyOn(InstanceModel, 'findOneAndUpdate').mockResolvedValue(null);
    const update = jest.spyOn(InstanceModel, 'updateOne').mockResolvedValue({} as never);

    await expect(service.provision('room')).resolves.toBeUndefined();
    expect(scheduler.releaseCapacity).toHaveBeenCalledTimes(1);
    expect(scheduler.releaseCapacity).toHaveBeenCalledWith('node', { cpu: 1, ramMb: 512, storageGb: 8 });
    expect(update).not.toHaveBeenCalled();
    expect(realtime.instanceStatus).not.toHaveBeenCalled();
    expect(adapters.forNode).not.toHaveBeenCalled();
  });

  it('can reclaim an abandoned boot on a full node using its existing reservation', async () => {
    const { scheduler, service, adapters } = fixture();
    const updatedAt = new Date(Date.now() - 11 * 60_000);
    jest.spyOn(InstanceModel, 'findOne').mockResolvedValue({
      id: 'room', status: InstanceStatus.BOOTING, nodeId: 'node', updatedAt,
      planId: 'plan', userId: 'owner',
    } as never);
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({ priceNgn: 0, cpu: 1, ramMb: 512, storageGb: 8 } as never);
    jest.spyOn(SshKeyModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(UserModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(NodeModel, 'findOne').mockResolvedValue({ id: 'node', status: 'ONLINE' } as never);
    const claim = jest.spyOn(InstanceModel, 'findOneAndUpdate')
      .mockResolvedValue({ id: 'room' } as never);
    jest.spyOn(InstanceModel, 'updateOne').mockResolvedValue({} as never);
    scheduler.reserveCapacity.mockResolvedValue(false);
    const createInstance = jest.fn().mockRejectedValue(new Error('runtime unavailable'));
    adapters.forNode.mockReturnValue({ createInstance });

    await expect(service.provision('room')).rejects.toThrow('runtime unavailable');
    expect(scheduler.selectNode).not.toHaveBeenCalled();
    expect(scheduler.reserveCapacity).not.toHaveBeenCalled();
    expect(claim).toHaveBeenLastCalledWith(
      { _id: 'room', deletedAt: null, status: InstanceStatus.BOOTING, nodeId: 'node', updatedAt },
      { $set: expect.objectContaining({ status: InstanceStatus.BOOTING, nodeId: 'node' }) },
      { new: true },
    );
    expect(createInstance).toHaveBeenCalledTimes(1);
    expect(scheduler.releaseCapacity).toHaveBeenCalledTimes(1);
  });
});
