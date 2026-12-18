import { InstanceModel } from '@nairacloud/mongoose';
import { ObjectId } from 'mongodb';
import { ReleaseDeploymentsService } from './release-deployments.service';

describe('workspace release status', () => {
  afterEach(() => jest.restoreAllMocks());

  function fixture() {
    const releaseId = new ObjectId();
    const findOne = jest.fn().mockResolvedValue({
      _id: releaseId, partnerId: 'partner', deploymentId: 'deploy',
      status: 'ACTIVE', instanceId: 'room', routeLabel: 'web',
    });
    const instance = jest.spyOn(InstanceModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => ({ hostname: 'room-host', partnerId: 'partner' }) }),
    } as never);
    const logs = jest.fn().mockResolvedValue([]);
    const service = new ReleaseDeploymentsService(
      { connection: { db: { collection: () => ({ findOne }) } } } as never,
      {} as never, {} as never, { lrange: logs } as never,
    );
    return { releaseId: String(releaseId), findOne, instance, logs, service };
  }

  it('gets the status and URL from one release read and one workspace-scoped instance read', async () => {
    const { releaseId, findOne, instance, logs, service } = fixture();
    await expect(service.getForWorkspace('workspace', releaseId, { includeLogs: false })).resolves.toMatchObject({
      id: releaseId, status: 'ACTIVE', isActive: true, url: 'https://room-host.nairacloud.xyz', logs: [],
    });
    expect(findOne).toHaveBeenCalledTimes(1);
    expect(instance).toHaveBeenCalledTimes(1);
    expect(instance).toHaveBeenCalledWith(expect.objectContaining({
      $or: [{ workspaceId: 'workspace' }, { userId: 'workspace' }],
    }));
    expect(logs).not.toHaveBeenCalled();
  });

  it('still loads logs by default and rejects a release outside the workspace', async () => {
    const { releaseId, instance, logs, service } = fixture();
    await service.getForWorkspace('workspace', releaseId);
    expect(logs).toHaveBeenCalledTimes(1);

    instance.mockReturnValueOnce({ select: () => ({ lean: async () => null }) } as never);
    await expect(service.getForWorkspace('other-workspace', releaseId, { includeLogs: false })).rejects.toThrow('Release not found');
  });
});
