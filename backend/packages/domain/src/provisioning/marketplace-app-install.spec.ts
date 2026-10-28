import { installMarketplaceAppInGuest, marketplaceAppPort, isMarketplaceAppImage } from './marketplace-app-install';

const mockedLean = jest.fn();

jest.mock('@nairacloud/mongoose', () => ({
  AppModel: {
    findOne: jest.fn(),
  },
}));

import { AppModel } from '@nairacloud/mongoose';

const mockFindOne = jest.mocked(AppModel.findOne) as unknown as jest.Mock;

describe('marketplaceAppPort', () => {
  it('returns the configured port for each binary app', () => {
    expect(marketplaceAppPort('gitea')).toBe(3000);
    expect(marketplaceAppPort('n8n')).toBe(5678);
    expect(marketplaceAppPort('chatwoot')).toBe(3000);
    expect(marketplaceAppPort('wordpress')).toBe(80);
    expect(marketplaceAppPort('nextcloud')).toBe(80);
    expect(marketplaceAppPort('mattermost')).toBe(8065);
    expect(marketplaceAppPort('jenkins')).toBe(8080);
    expect(marketplaceAppPort('plane')).toBe(8080);
    expect(marketplaceAppPort('appwrite')).toBe(80);
    expect(marketplaceAppPort('supabase')).toBe(80);
    expect(marketplaceAppPort('rakazo')).toBe(5173);
  });

  it('returns null for unknown images', () => {
    expect(marketplaceAppPort('ubuntu-24.04')).toBeNull();
    expect(marketplaceAppPort('not-an-app')).toBeNull();
  });
});

describe('isMarketplaceAppImage', () => {
  it('returns true for allowed app images', () => {
    expect(isMarketplaceAppImage('gitea')).toBe(true);
    expect(isMarketplaceAppImage('n8n')).toBe(true);
    expect(isMarketplaceAppImage('rakazo')).toBe(true);
  });

  it('returns false for OS images and unknown strings', () => {
    expect(isMarketplaceAppImage('ubuntu-24.04')).toBe(false);
    expect(isMarketplaceAppImage('debian-12')).toBe(false);
    expect(isMarketplaceAppImage('random')).toBe(false);
  });
});

describe('installMarketplaceAppInGuest', () => {
  const exec = jest.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    jest.clearAllMocks();
    exec.mockResolvedValue(undefined);
    mockedLean.mockResolvedValue(null);
    mockFindOne.mockImplementation(() => ({
      lean: () => mockedLean(),
    }));
  });

  it('returns null and does not exec for an image with no binary installer', async () => {
    const result = await installMarketplaceAppInGuest({
      image: 'ubuntu-24.04',
      exec,
    });
    expect(result).toBeNull();
    expect(exec).not.toHaveBeenCalled();
  });

  it('substitutes the env file path into docker install scripts and returns the port', async () => {
    mockedLean.mockResolvedValue({ defaultPort: 5678 });
    const envFile = '/opt/nairacloud/instances/inst_abc.env';

    const result = await installMarketplaceAppInGuest({
      image: 'n8n',
      exec,
      envFile,
    });

    expect(result).toBe(5678);
    expect(exec).toHaveBeenCalledTimes(1);
    const script = exec.mock.calls[0][0];
    expect(script).toContain(envFile);
    expect(script).not.toContain('/etc/nairacloud/.env');
    expect(script).toContain('n8nio/n8n:latest');
    expect(mockFindOne).toHaveBeenCalledWith({ slug: 'n8n' });
  });

  it('falls back to the spec port when the app has no defaultPort', async () => {
    mockedLean.mockResolvedValue({});

    const result = await installMarketplaceAppInGuest({
      image: 'n8n',
      exec,
      envFile: '/opt/nairacloud/instances/inst_abc.env',
    });

    expect(result).toBe(5678);
  });

  it('propagates exec errors', async () => {
    mockedLean.mockResolvedValue({ defaultPort: 80 });
    exec.mockRejectedValue(new Error('ssh connection failed'));

    await expect(
      installMarketplaceAppInGuest({
        image: 'wordpress',
        exec,
      }),
    ).rejects.toThrow('ssh connection failed');
  });
});
