import { enrichManifestWithAi } from './ai-enrichment';
import type { MigrationManifestData } from './migration.types';

function sampleManifest(): MigrationManifestData {
  return {
    source: { os: 'Ubuntu 24.04', cpu: 2, memoryMb: 2048, disks: [] },
    runtimes: [{ name: 'node', version: 'v22.0.0' }],
    applications: [
      {
        id: 'app-1',
        name: 'api',
        kind: 'unknown',
        manager: 'unknown',
        rootPath: '/var/www/api',
        envFiles: [],
        envKeys: ['DATABASE_URL', 'PORT'],
        dependencies: ['express'],
        persistentPaths: [],
        databaseIds: [],
        domains: ['api.example.com'],
        migratable: false,
        requiresDocker: false,
        requiresPrivileged: false,
        notes: [],
      },
    ],
    databases: [
      {
        id: 'db-1',
        engine: 'postgresql',
        migratable: true,
        notes: [],
      },
    ],
    containers: [],
    volumes: [],
    networking: { proxies: [], domains: ['api.example.com'], openPorts: [] },
    cron: [],
    requirements: {
      cpu: 1,
      ramMb: 512,
      storageGb: 10,
      needsDocker: false,
      needsPrivileged: false,
    },
    warnings: [],
  };
}

describe('enrichManifestWithAi', () => {
  const originalKey = process.env.GROQ_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    jest.restoreAllMocks();
  });

  it('returns the original manifest when GROQ_API_KEY is missing', async () => {
    delete process.env.GROQ_API_KEY;
    const manifest = sampleManifest();
    const result = await enrichManifestWithAi(manifest);
    expect(result.insights).toBeNull();
    expect(result.manifest).toEqual(manifest);
  });

  it('applies safe unknown→kind patches and never invents docker kinds', async () => {
    process.env.GROQ_API_KEY = 'test-key';
    jest.spyOn(require('axios'), 'post').mockResolvedValue({
      data: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: 'Node API with Postgres.',
                highlights: ['Node app on port env'],
                risks: ['Confirm DATABASE_URL'],
                nextSteps: ['Assess against a running instance'],
                applications: [
                  { id: 'app-1', kind: 'node', notes: ['Looks like Express'] },
                ],
                databases: [{ id: 'db-1', notes: ['Dump with pg_dump'] }],
              }),
            },
          },
        ],
      },
    });

    const result = await enrichManifestWithAi(sampleManifest());
    expect(result.insights?.summary).toContain('Node API');
    expect(result.manifest.applications[0].kind).toBe('node');
    expect(result.manifest.applications[0].notes).toEqual(
      expect.arrayContaining(['Looks like Express']),
    );
    expect(result.manifest.databases[0].notes).toEqual(
      expect.arrayContaining(['Dump with pg_dump']),
    );
  });

  it('rejects model docker kinds for unknown applications', async () => {
    process.env.GROQ_API_KEY = 'test-key';
    jest.spyOn(require('axios'), 'post').mockResolvedValue({
      data: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                summary: 'Ambiguous workload.',
                applications: [{ id: 'app-1', kind: 'docker-compose', notes: ['maybe compose'] }],
              }),
            },
          },
        ],
      },
    });

    const result = await enrichManifestWithAi(sampleManifest());
    expect(result.manifest.applications[0].kind).toBe('unknown');
    expect(result.manifest.applications[0].notes).toEqual(
      expect.arrayContaining(['maybe compose']),
    );
  });
});
