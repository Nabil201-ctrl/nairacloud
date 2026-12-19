import { InstanceModel, InstanceStatus, NodeModel, PlanModel, SshKeyModel, UserModel } from '@nairacloud/mongoose';
import { ProvisioningService } from './provisioning.service';

describe('provisioning claims', () => {
  afterEach(() => jest.restoreAllMocks());

  function fixture(partnerProgramId = 'partner_deplogram') {
    const scheduler = {
      selectNode: jest.fn().mockResolvedValue({ ok: true, node: { id: 'node' } }),
      reserveCapacity: jest.fn().mockResolvedValue(true),
      releaseCapacity: jest.fn().mockResolvedValue(undefined),
    };
    const adapters = { forNode: jest.fn() };
    const realtime = { instanceStatus: jest.fn(), provisioningProgress: jest.fn() };
    const config = {
      get: jest.fn((key: string) =>
        key === 'DEPLOGRAM_PARTNER_PROGRAM_ID' ? partnerProgramId : undefined,
      ),
    };
    const queue = { add: jest.fn() };
    const service = new ProvisioningService(
      scheduler as never, adapters as never, {} as never, realtime as never,
      config as never, {} as never, queue as never,
    );
    return { scheduler, service, realtime, adapters, config, queue };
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

  it('auto-schedules Deplogram partner instances on manual plans', async () => {
    const { scheduler, service, realtime } = fixture();
    jest.spyOn(InstanceModel, 'findOne').mockResolvedValue({
      id: 'room', status: InstanceStatus.CREATING, planId: 'plan', userId: 'owner',
      partnerId: 'partner_deplogram',
    } as never);
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({
      priceNgn: 0, cpu: 1, ramMb: 512, storageGb: 8,
      dedicated: true, allocationMode: 'manual',
    } as never);
    jest.spyOn(SshKeyModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(UserModel, 'findOne').mockResolvedValue(null);
    scheduler.selectNode.mockResolvedValue({
      ok: false, reason: 'NO_CAPACITY', detail: 'fleet full', skipped: [],
    });
    const update = jest.spyOn(InstanceModel, 'updateOne').mockResolvedValue({ matchedCount: 0 } as never);

    await service.provision('room');

    expect(scheduler.selectNode).toHaveBeenCalledWith(
      { cpu: 1, ramMb: 512, storageGb: 8 },
      expect.objectContaining({ userId: 'owner', capSet: 'minimal' }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'room' }),
      { $set: { status: InstanceStatus.WAITLISTED } },
    );
    expect(realtime.provisioningProgress).toHaveBeenCalledWith('room', 'owner', 'scheduling');
  });

  it('keeps non-Deplogram manual plans waitlisted without scheduling', async () => {
    const { scheduler, service, realtime } = fixture();
    jest.spyOn(InstanceModel, 'findOne').mockResolvedValue({
      id: 'room', status: InstanceStatus.CREATING, planId: 'plan', userId: 'owner',
      partnerId: 'other_partner',
    } as never);
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({
      priceNgn: 0, cpu: 1, ramMb: 512, storageGb: 8,
      dedicated: true, allocationMode: 'manual',
    } as never);
    jest.spyOn(SshKeyModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(UserModel, 'findOne').mockResolvedValue(null);
    jest.spyOn(InstanceModel, 'updateOne').mockResolvedValue({ matchedCount: 0 } as never);

    await service.provision('room');

    expect(scheduler.selectNode).not.toHaveBeenCalled();
    expect(realtime.provisioningProgress).not.toHaveBeenCalled();
  });

  it('sweeps waitlisted Deplogram partner instances on manual plans', async () => {
    const { service } = fixture();
    const partnerOrder = {
      id: 'partner-order', status: InstanceStatus.WAITLISTED, planId: 'plan',
      userId: 'owner', partnerId: 'partner_deplogram',
    };
    const ordinaryOrder = {
      id: 'ordinary-order', status: InstanceStatus.WAITLISTED, planId: 'plan',
      userId: 'owner', partnerId: 'other_partner',
    };
    jest.spyOn(InstanceModel, 'find').mockResolvedValue([partnerOrder, ordinaryOrder] as never);
    jest.spyOn(PlanModel, 'findOne').mockResolvedValue({
      priceNgn: 0, cpu: 1, ramMb: 512, storageGb: 8,
      dedicated: true, allocationMode: 'manual',
    } as never);
    const provision = jest.spyOn(service, 'provision').mockResolvedValue(undefined);
    jest.spyOn(InstanceModel, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ status: InstanceStatus.WAITLISTED }),
    } as never);

    await service.sweepWaitlist();

    expect(provision).toHaveBeenCalledTimes(1);
    expect(provision).toHaveBeenCalledWith('partner-order');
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
