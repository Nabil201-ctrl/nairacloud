import { NotFoundException } from '@nestjs/common';
import { PartnerProgramModel } from '@nairacloud/mongoose';
import { createHash } from 'node:crypto';
import { ReleaseDeploymentsService } from './release-deployments.service';

describe('release source archive validation', () => {
  afterEach(() => jest.restoreAllMocks());

  const service = new ReleaseDeploymentsService({} as never, {} as never, {} as never, {} as never);
  const input = {
    deploymentId: 'deploy', projectId: 'project', instanceId: 'room',
    sha256: 'a'.repeat(64), startCommand: 'npm start', port: 3000,
  };

  it('accepts a source archive at the 25 MiB limit', async () => {
    const archive = Buffer.alloc(25 * 1024 * 1024, 97);
    jest.spyOn(PartnerProgramModel, 'findOne').mockReturnValue({
      lean: async () => null,
    } as never);

    await expect(service.submit('partner', {
      ...input,
      artifactBase64: archive.toString('base64'),
      sha256: createHash('sha256').update(archive).digest('hex'),
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each(['Zg=', 'Zm=9', 'Zm9v\n', 'Zm9v\nAAA', '====', 'Zg==    '])(
    'rejects malformed base64 %j before looking up the partner',
    async (artifactBase64) => {
      const partner = jest.spyOn(PartnerProgramModel, 'findOne');
      await expect(service.submit('partner', { ...input, artifactBase64 })).rejects.toThrow('Artifact must be valid base64');
      expect(partner).not.toHaveBeenCalled();
    },
  );
});
