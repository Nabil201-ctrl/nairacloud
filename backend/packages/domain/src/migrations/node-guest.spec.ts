import { aes256GcmEncrypt } from '@nairacloud/common';
import { NodeGuest } from './node-guest';

function node(overrides: Partial<{ ip: string; sshPasswordEnc: string; sshKnownHosts: string | null }> = {}) {
  const encKey = 'test-enc-key-12345678901234567890123456789012';
  const passwordEnc = aes256GcmEncrypt('password', encKey);
  return {
    id: 'n1',
    ip: overrides.ip ?? '1.2.3.4',
    sshPasswordEnc: overrides.sshPasswordEnc ?? passwordEnc,
    sshKnownHosts: overrides.sshKnownHosts ?? null,
  } as any;
}

describe('NodeGuest host-key policy', () => {
  const encKey = 'test-enc-key-12345678901234567890123456789012';

  it('rejects a destination node with no registered SSH host key (no accept-new fallback)', async () => {
    const guest = new NodeGuest(node({ sshKnownHosts: null }), 'i1', encKey);
    await expect((guest as any).sshOpts()).rejects.toThrow(/no registered SSH host key/);
  });

  it('uses StrictHostKeyChecking=yes when a host key is registered', async () => {
    const knownHosts = '1.2.3.4 ssh-rsa AAAAB3...';
    const guest = new NodeGuest(node({ sshKnownHosts: knownHosts }), 'i1', encKey);
    const opts = await (guest as any).sshOpts();
    expect(opts).toContain('StrictHostKeyChecking=yes');
    expect(opts).not.toContain('accept-new');
    expect(opts).toContain(`UserKnownHostsFile=${guest['knownHostsPath']}`);
  });
});
