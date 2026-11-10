import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { AppError } from '@nairacloud/common';
import {
  assertKeyPairMatch,
  derivePublicKeyFromPrivate,
  normalizePublicKey,
} from './ssh-keys';

function makeOpenSshEd25519Pair(): { privateKey: string; publicKey: string } {
  const dir = mkdtempSync(join(tmpdir(), 'nc-test-key-'));
  const keyPath = join(dir, 'id_ed25519');
  try {
    execFileSync(
      '/usr/bin/ssh-keygen',
      ['-t', 'ed25519', '-N', '', '-f', keyPath, '-C', 'nairacloud-test'],
      { stdio: 'ignore' },
    );
    return {
      privateKey: readFileSync(keyPath, 'utf8'),
      publicKey: readFileSync(`${keyPath}.pub`, 'utf8').trim(),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('ssh-keys', () => {
  it('normalizes public key lines', () => {
    expect(normalizePublicKey('ssh-ed25519 AAAAC3 comment here')).toBe('ssh-ed25519 AAAAC3');
  });

  it('derives and matches an OpenSSH ed25519 pair', () => {
    const { privateKey, publicKey } = makeOpenSshEd25519Pair();
    const derived = derivePublicKeyFromPrivate(privateKey);
    expect(derived).toBe(normalizePublicKey(publicKey));
    expect(assertKeyPairMatch(privateKey, publicKey)).toBe(normalizePublicKey(publicKey));
  });

  it('rejects mismatched pairs', () => {
    const a = makeOpenSshEd25519Pair();
    const b = makeOpenSshEd25519Pair();
    expect(() => assertKeyPairMatch(a.privateKey, b.publicKey)).toThrow(AppError);
  });

  it('rejects empty private keys', () => {
    expect(() => derivePublicKeyFromPrivate('')).toThrow(AppError);
  });
});
