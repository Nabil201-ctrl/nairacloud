import {
  envFileWriteCommand,
  installMarketplaceAppInGuest,
  marketplaceAppPort,
  isMarketplaceAppImage,
} from './marketplace-app-install';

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

describe('envFileWriteCommand', () => {
  it('writes every user and managed-service key into the instance env file', () => {
    const cmd = envFileWriteCommand('/opt/nairacloud/instances/inst_abc.env', {
      API_KEY: 'user-secret',
      DATABASE_URL: 'postgres://nc:pw@127.0.0.1:5432/nc_abc',
      N8N_HOST: 'a3f2-mybox.nairacloud.xyz',
    });
    const encoded = /echo '([^']+)'/.exec(cmd)?.[1] ?? '';
    const file = Buffer.from(encoded, 'base64').toString();

    expect(cmd).toContain('/opt/nairacloud/instances/inst_abc.env');
    expect(file).toContain('API_KEY="user-secret"');
    expect(file).toContain('DATABASE_URL="postgres://nc:pw@127.0.0.1:5432/nc_abc"');
    expect(file).toContain('N8N_HOST="a3f2-mybox.nairacloud.xyz"');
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
      instanceId: 'inst_abc',
      exec,
      envFile,
    });

    expect(result).toBe(5678);
    expect(exec).toHaveBeenCalledTimes(1);
    const script = exec.mock.calls[0][0];
    expect(script).toContain(envFile);
    expect(script).not.toContain('/etc/nairacloud/.env');
    expect(script).toContain('n8nio/n8n:latest');
    // The app joins the guest's netns so the edge can reach it at the guest IP.
    expect(script).toContain('--network container:nc-inst_abc');
    expect(script).toContain('--name nc-inst_abc-app');
    // Env from the control plane reaches the app container via --env-file.
    expect(script).toContain(`--env-file ${envFile}`);
    // The command is persisted per instance so the agent can replay it.
    expect(script).toContain('/opt/nairacloud/instances/nc-inst_abc-app.run');
    expect(script).not.toContain('__GUEST__');
    expect(script).not.toContain('__CONTAINER__');
    expect(mockFindOne).toHaveBeenCalledWith({ slug: 'n8n' });
  });

  it('falls back to the spec port when the app has no defaultPort', async () => {
    mockedLean.mockResolvedValue({});

    const result = await installMarketplaceAppInGuest({
      image: 'n8n',
      instanceId: 'inst_abc',
      exec,
      envFile: '/opt/nairacloud/instances/inst_abc.env',
    });

    expect(result).toBe(5678);
  });

  it('runs in-guest installers through execInGuest', async () => {
    mockedLean.mockResolvedValue({});
    const execInGuest = jest.fn().mockResolvedValue(undefined);

    const result = await installMarketplaceAppInGuest({
      image: 'gitea',
      instanceId: 'inst_abc',
      exec,
      execInGuest,
      envFile: '/opt/nairacloud/instances/inst_abc.env',
    });

    expect(result).toBe(3000);
    expect(exec).not.toHaveBeenCalled();
    expect(execInGuest).toHaveBeenCalledTimes(1);
    const script = execInGuest.mock.calls[0][0];
    expect(script).toContain('gitea web --port 3000');
    // The in-guest app gets the customer's env vars too.
    expect(script).toContain('/opt/nairacloud/instances/inst_abc.env');
    expect(script).toContain('. /etc/nairacloud/gitea.env');
  });

  it('rejects docker installers without an instance id', async () => {
    mockedLean.mockResolvedValue({});

    await expect(installMarketplaceAppInGuest({ image: 'n8n', exec })).rejects.toThrow(
      'needs an instance id',
    );
    expect(exec).not.toHaveBeenCalled();
  });

  it('propagates exec errors', async () => {
    mockedLean.mockResolvedValue({ defaultPort: 80 });
    exec.mockRejectedValue(new Error('ssh connection failed'));

    await expect(
      installMarketplaceAppInGuest({
        image: 'wordpress',
        instanceId: 'inst_abc',
        exec,
      }),
    ).rejects.toThrow('ssh connection failed');
  });
});
