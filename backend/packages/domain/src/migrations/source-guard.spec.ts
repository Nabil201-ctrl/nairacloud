import { AppError } from '@nairacloud/common';
import { assertSafeSourceHost, assertValidSshPort } from './source-guard';

describe('source-guard', () => {
  it('rejects loopback and private IPv4 literals', async () => {
    await expect(assertSafeSourceHost('127.0.0.1')).rejects.toBeInstanceOf(AppError);
    await expect(assertSafeSourceHost('10.1.2.3')).rejects.toBeInstanceOf(AppError);
    await expect(assertSafeSourceHost('192.168.1.10')).rejects.toBeInstanceOf(AppError);
    await expect(assertSafeSourceHost('169.254.169.254')).rejects.toBeInstanceOf(AppError);
  });

  it('rejects reserved hostnames', async () => {
    await expect(assertSafeSourceHost('localhost')).rejects.toBeInstanceOf(AppError);
    await expect(assertSafeSourceHost('metadata.google.internal')).rejects.toBeInstanceOf(AppError);
  });

  it('allows a public IP literal', async () => {
    await expect(assertSafeSourceHost('8.8.8.8')).resolves.toBeUndefined();
  });

  it('allows private addresses only when explicitly enabled', async () => {
    await expect(assertSafeSourceHost('10.1.2.3', { allowPrivate: true })).resolves.toBeUndefined();
  });

  it('validates SSH ports', () => {
    expect(() => assertValidSshPort(22)).not.toThrow();
    expect(() => assertValidSshPort(0)).toThrow(AppError);
    expect(() => assertValidSshPort(70000)).toThrow(AppError);
    expect(() => assertValidSshPort(22.5)).toThrow(AppError);
  });
});
