import { JOBS } from '@nairacloud/common';
import { InstanceModel } from '@nairacloud/mongoose';
import { BuildQueueProcessor } from './build-queue.processor';

describe('release worker terminal failure events', () => {
  afterEach(() => jest.restoreAllMocks());

  function fixture(lockHolder?: string) {
    const releases = {
      findForWorker: jest.fn().mockResolvedValue({ instanceId: 'guest', projectId: 'project', status: 'RUNNING' }),
      getProjectRoute: jest.fn().mockResolvedValue(null),
      updateInProgress: jest.fn().mockResolvedValue(true),
    };
    const worker = Object.create(BuildQueueProcessor.prototype) as BuildQueueProcessor;
    Object.assign(worker, { releases, logger: { warn: jest.fn() } });
    jest.spyOn(InstanceModel, 'findOne').mockReturnValue({
      select: () => ({ lean: async () => ({ deplogramPendingReleaseId: lockHolder }) }),
    } as never);
    const getState = jest.fn().mockResolvedValue('failed');
    const job = {
      id: 'deplogram-release-release',
      name: JOBS.DEPLOY_RELEASE,
      data: { releaseId: 'release', partnerId: 'partner' },
      getState,
    };
    return { worker, releases, job, getState };
  }

  it('leaves scheduled retries alone', async () => {
    const { worker, releases, job, getState } = fixture();
    getState.mockResolvedValue('delayed');

    await worker.onJobFailed(job as never, new Error('temporary error'));

    expect(releases.findForWorker).not.toHaveBeenCalled();
    expect(releases.updateInProgress).not.toHaveBeenCalled();
  });

  it('marks a stalled release terminal when it no longer holds the activation lock', async () => {
    const { worker, releases, job } = fixture();

    await worker.onJobFailed(job as never, new Error('job stalled'));

    expect(releases.updateInProgress).toHaveBeenCalledWith('release', 'partner', {
      status: 'FAILED', error: 'Deployment job failed: job stalled',
    });
  });

  it('preserves the activation lock when the interrupted route may require repair', async () => {
    const { worker, releases, job } = fixture('release');
    const updateInstance = jest.spyOn(InstanceModel, 'updateOne');

    await worker.onJobFailed(job as never, new Error('job stalled'));

    expect(releases.updateInProgress).toHaveBeenCalledWith('release', 'partner', expect.objectContaining({
      status: 'RECOVERY_REQUIRED',
    }));
    expect(updateInstance).not.toHaveBeenCalled();
  });
});
