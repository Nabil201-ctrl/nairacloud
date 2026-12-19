import { PartnerProgramModel, InstanceModel } from '@nairacloud/mongoose';
import { createHash } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { ReleaseDeploymentsService } from './release-deployments.service';

describe('release route labels on shared instances', () => {
  afterEach(() => jest.restoreAllMocks());

  const archive = Buffer.from('console.log("hello")');
  const input = {
    deploymentId: 'deploy_1',
    instanceId: 'room',
    projectId: 'project_1',
    projectName: 'test-projects',
    artifactBase64: archive.toString('base64'),
    sha256: createHash('sha256').update(archive).digest('hex'),
    startCommand: 'npm start',
    port: 3000,
  };

  function fixture(options: {
    hostname: string;
    existingReleases?: Array<{ projectId: string; routeLabel: string }>;
    usedLabels?: string[];
  }) {
    const instance = {
      _id: 'room',
      partnerId: 'partner_1',
      hostname: options.hostname,
      status: 'RUNNING',
      routes: [{ label: 'web', originPort: 80 }],
    };
    jest.spyOn(PartnerProgramModel, 'findOne').mockReturnValue({
      lean: async () => ({ _id: 'partner_1', isActive: true }),
    } as never);
    const findInstance = jest.spyOn(InstanceModel, 'findOne').mockReturnValue({
      lean: async () => instance,
    } as never);
    const updateInstance = jest.spyOn(InstanceModel, 'findOneAndUpdate').mockReturnValue({
      lean: async () => ({ ...instance, hostname: 'test-projects' }),
    } as never);

    const insertedId = new ObjectId();
    const inserted: any[] = [];
    const releases = {
      findOne: jest.fn(async (filter: any) => {
        if (filter.partnerId && filter.deploymentId) return null;
        if (filter.projectId && filter.routeLabel) return null;
        if (filter.instanceId && filter.status?.$in && !filter.projectId) {
          return options.existingReleases?.[0] ?? null;
        }
        return null;
      }),
      find: jest.fn((filter: any) => ({
        toArray: async () => {
          if (filter.projectId && filter.projectId.$ne) {
            return (options.usedLabels ?? []).map((routeLabel) => ({ routeLabel }));
          }
          return [];
        },
      })),
      insertOne: jest.fn(async (doc: any) => {
        inserted.push(doc);
        return { insertedId };
      }),
      updateOne: jest.fn(async () => ({ modifiedCount: 1 })),
    };
    const db = { collection: jest.fn(() => releases) };
    const service = new ReleaseDeploymentsService(
      { connection: { db } } as never,
      { getJob: jest.fn(), add: jest.fn() } as never,
      { getOrThrow: () => 'test-encryption-key' } as never,
      {} as never,
    );
    jest.spyOn(service as any, 'storeSourceArtifact').mockResolvedValue('source-artifact');
    jest.spyOn(service as any, 'enqueueRelease').mockResolvedValue(undefined);
    return { service, findInstance, updateInstance, inserted, insertedId };
  }

  it('gives the first project on a fresh instance the bare-hostname web route', async () => {
    const { service, updateInstance, inserted } = fixture({ hostname: 'old-name' });

    const release = await service.submit('partner_1', input);

    expect(release.routeLabel).toBe('web');
    expect(inserted[0].routeLabel).toBe('web');
    expect(updateInstance).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'room' }),
      expect.objectContaining({ $set: expect.objectContaining({ hostname: 'test-projects' }) }),
      expect.anything(),
    );
  });

  it('gives later projects on a shared instance their own route label', async () => {
    const { service, updateInstance, inserted } = fixture({
      hostname: 'test-projects',
      existingReleases: [{ projectId: 'project_0', routeLabel: 'web' }],
      usedLabels: ['web'],
    });

    const release = await service.submit('partner_1', {
      ...input,
      deploymentId: 'deploy_2',
      projectId: 'project_2',
      projectName: 'second-app',
    });

    expect(release.routeLabel).toBe('second-app');
    expect(inserted[0].routeLabel).toBe('second-app');
    expect(updateInstance.mock.calls[0][1]).not.toHaveProperty('$set.hostname');
  });

  it('keeps web only for the first project and avoids taking it from another live project', async () => {
    const { service, inserted } = fixture({
      hostname: 'test-projects',
      existingReleases: [{ projectId: 'project_0', routeLabel: 'web' }],
      usedLabels: ['web'],
    });

    const release = await service.submit('partner_1', {
      ...input,
      deploymentId: 'deploy_3',
      projectId: 'project_3',
      projectName: 'web',
    });

    expect(release.routeLabel).toBe('app');
    expect(inserted[0].routeLabel).toBe('app');
  });
});
