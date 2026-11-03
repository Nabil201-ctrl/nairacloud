import {
  backupAbsPath,
  backupManifestPath,
  backupRelPath,
  backupRoot,
} from './backup-storage';

describe('backup-storage paths', () => {
  it('keeps relative paths stable for catalog traceability', () => {
    expect(backupRelPath('inst1', 'bak1')).toBe('inst1/bak1.tar.gz');
    expect(backupAbsPath('inst1', 'bak1', '/var/lib/nairacloud/backups')).toBe(
      '/var/lib/nairacloud/backups/inst1/bak1.tar.gz',
    );
    expect(backupManifestPath('inst1', 'bak1', '/var/lib/nairacloud/backups')).toBe(
      '/var/lib/nairacloud/backups/inst1/bak1.manifest.json',
    );
  });

  it('defaults BACKUP_ROOT', () => {
    const prev = process.env.BACKUP_ROOT;
    delete process.env.BACKUP_ROOT;
    expect(backupRoot()).toBe('/var/lib/nairacloud/backups');
    if (prev !== undefined) process.env.BACKUP_ROOT = prev;
  });
});
