import { backupRelPath, nodeBackupPath } from './backup-storage';

describe('cluster backup paths', () => {
  it('places each archive under its instance directory on the node', () => {
    expect(backupRelPath('guest-1', 'backup-2')).toBe('guest-1/backup-2.tar.gz');
    expect(nodeBackupPath('guest-1', 'backup-2')).toBe('/var/lib/nairacloud/workspace-backups/guest-1/backup-2.tar.gz');
  });

  it.each(['../other', '/root', 'file $(id)', 'file;cmd', ''])('rejects unsafe IDs %j', (id) => {
    expect(() => nodeBackupPath(id, 'backup-2')).toThrow('Invalid cluster backup ID');
    expect(() => nodeBackupPath('guest-1', id)).toThrow('Invalid cluster backup ID');
  });
});
