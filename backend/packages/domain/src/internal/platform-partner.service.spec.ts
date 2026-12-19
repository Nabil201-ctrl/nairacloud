import { ServiceUnavailableException } from '@nestjs/common';
import { PartnerProgramModel } from '@nairacloud/mongoose';
import { PlatformPartnerService } from './platform-partner.service';

function configWith(values: Record<string, string | undefined>) {
  return { get: (key: string) => values[key] } as never;
}

describe('PlatformPartnerService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('creates the configured partner program when it is missing', async () => {
    jest.spyOn(PartnerProgramModel, 'findOne').mockReturnValue({
      lean: async () => null,
    } as never);
    const create = jest.spyOn(PartnerProgramModel, 'create').mockResolvedValue({} as never);
    const service = new PlatformPartnerService(
      configWith({
        DEPLOGRAM_PARTNER_PROGRAM_ID: 'partner_platform',
        DEPLOGRAM_PLATFORM_EMAIL: 'platform@example.test',
      }),
    );

    await expect(service.ensureConfigured()).resolves.toBe('partner_platform');

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      _id: 'partner_platform',
      companyName: 'Deplogram Platform',
      contactEmail: 'platform@example.test',
      tier: 'enterprise',
      wholesaleDiscount: 0,
      isActive: true,
      apiTokenPrefix: expect.stringMatching(/^nc_partner_[A-Za-z0-9_-]/),
      apiToken: expect.stringMatching(/^\$argon2/),
    }));
  });

  it('reuses an active partner program without rewriting it', async () => {
    jest.spyOn(PartnerProgramModel, 'findOne').mockReturnValue({
      lean: async () => ({
        companyName: 'Deplogram Platform',
        isActive: true,
        apiToken: '$argon2id$stored-hash',
        apiTokenPrefix: 'nc_partner_x',
      }),
    } as never);
    const update = jest.spyOn(PartnerProgramModel, 'updateOne');
    const create = jest.spyOn(PartnerProgramModel, 'create');
    const service = new PlatformPartnerService(
      configWith({ DEPLOGRAM_PARTNER_PROGRAM_ID: 'partner_platform' }),
    );

    await expect(service.ensureConfigured()).resolves.toBe('partner_platform');
    expect(update).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('fails clearly instead of reactivating an inactive partner program', async () => {
    jest.spyOn(PartnerProgramModel, 'findOne').mockReturnValue({
      lean: async () => ({
        companyName: 'Deplogram Platform',
        isActive: false,
        apiToken: '$argon2id$stored-hash',
        apiTokenPrefix: 'nc_partner_x',
      }),
    } as never);
    const update = jest.spyOn(PartnerProgramModel, 'updateOne');
    const service = new PlatformPartnerService(
      configWith({ DEPLOGRAM_PARTNER_PROGRAM_ID: 'partner_platform' }),
    );

    await expect(service.ensureConfigured()).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(update).not.toHaveBeenCalled();
  });

  it('returns null when no partner program is configured', async () => {
    const findOne = jest.spyOn(PartnerProgramModel, 'findOne');
    const service = new PlatformPartnerService(configWith({}));

    await expect(service.ensureConfigured()).resolves.toBeNull();
    expect(findOne).not.toHaveBeenCalled();
  });
});
