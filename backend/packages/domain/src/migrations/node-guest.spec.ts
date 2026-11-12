import { aes256GcmEncrypt } from '@nairacloud/common';
import { NodeGuest } from './node-guest';

describe('NodeGuest', () => {
  const encKey = 'test-enc-key-12345678901234567890123456789012';

  it('accepts password credentials', () => {
    const guest = new NodeGuest(
      {
        id: 'n1',
        ip: '1.2.3.4',
        sshPasswordEnc: aes256GcmEncrypt('password', encKey),
      },
      'i1',
      encKey,
    );
    expect(guest.container).toBe('nc-i1');
  });

  it('accepts private-key credentials without a password', () => {
    const guest = new NodeGuest(
      {
        id: 'n1',
        ip: '1.2.3.4',
        sshKeyPrivateEnc: aes256GcmEncrypt(
          '-----BEGIN OPENSSH PRIVATE KEY-----\nxxx\n-----END OPENSSH PRIVATE KEY-----',
          encKey,
        ),
        sshKeyPublic: 'ssh-ed25519 AAAAC3 nairacloud',
      },
      'i1',
      encKey,
    );
    expect(guest.container).toBe('nc-i1');
  });

  it('rejects a node with neither password nor private key', () => {
    expect(
      () =>
        new NodeGuest(
          {
            id: 'n1',
            ip: '1.2.3.4',
          },
          'i1',
          encKey,
        ),
    ).toThrow(/ssh credentials missing/);
  });
});
