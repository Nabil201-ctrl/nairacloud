import { buildManifest, parseSections } from './manifest.builder';

const RAW = `
===NC_SECTION:os===
PRETTY_NAME="Ubuntu 22.04.4 LTS"
ID=ubuntu
VERSION_ID="22.04"
--uname--
Linux 5.15.0 x86_64
--hostname--
web-1
--cpu--
2
--mem--
Mem: 2048 1000 1048 10 200 900
--disk--
Filesystem 1024-blocks Used Available Capacity Mounted on
/dev/vda1 41943040 10485760 31457280 25% /
===NC_END:os===
===NC_SECTION:runtimes===
node\tv20.11.0
npm\t10.2.0
psql\tpsql (PostgreSQL) 16.2
===NC_END:runtimes===
===NC_SECTION:databases===
psql\tpsql (PostgreSQL) 16.2
--listeners--
LISTEN 0 128 0.0.0.0:5432 0.0.0.0:* users:(("postgres",pid=1,fd=7))
===NC_END:databases===
===NC_SECTION:proxies===
--rules--
server_name shop.example.com;
listen 80;
proxy_pass http://127.0.0.1:3000;
root /var/www/shop;
===NC_END:proxies===
===NC_SECTION:envfiles===
/var/www/shop/.env
===NC_END:envfiles===
===NC_SECTION:envkeys===
--file:/var/www/shop/.env--
DATABASE_URL
PORT
===NC_END:envkeys===
===NC_SECTION:projects===
/var/www/shop/package.json
===NC_END:projects===
===NC_SECTION:projectmeta===
--file:/var/www/shop/package.json--
{"name":"shop","scripts":{"start":"node server.js"},"dependencies":{"express":"^4"}}
===NC_END:projectmeta===
===NC_SECTION:openports===
LISTEN 0 128 0.0.0.0:3000 0.0.0.0:* users:(("node",pid=2,fd=7))
===NC_END:openports===
`;

describe('manifest.builder', () => {
  it('parses section markers', () => {
    const sections = parseSections(RAW);
    expect(Object.keys(sections).sort()).toEqual([
      'databases',
      'envfiles',
      'envkeys',
      'openports',
      'os',
      'projectmeta',
      'projects',
      'proxies',
      'runtimes',
    ]);
  });

  it('builds applications, databases and requirements', () => {
    const manifest = buildManifest(parseSections(RAW));
    expect(manifest.source.hostname).toBe('web-1');
    expect(manifest.source.cpu).toBe(2);
    expect(manifest.source.memoryMb).toBe(2048);
    expect(manifest.applications).toHaveLength(1);
    const app = manifest.applications[0];
    expect(app.kind).toBe('node');
    expect(app.rootPath).toBe('/var/www/shop');
    expect(app.entrypoint).toBe('node server.js');
    expect(app.envKeys).toEqual(['DATABASE_URL', 'PORT']);
    expect(app.databaseIds).toContain('postgresql-5432');
    expect(app.domains).toContain('shop.example.com');
    expect(manifest.databases[0].engine).toBe('postgresql');
    expect(manifest.databases[0].envFile).toBe('/var/www/shop/.env');
    expect(manifest.requirements.needsDocker).toBe(false);
    expect(manifest.requirements.storageGb).toBeGreaterThanOrEqual(10);
  });

  it('flags an empty source', () => {
    const manifest = buildManifest({});
    expect(manifest.applications).toHaveLength(0);
    expect(manifest.warnings.length).toBeGreaterThan(0);
  });
});
