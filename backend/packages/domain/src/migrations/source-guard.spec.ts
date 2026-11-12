import { AppError } from '@nairacloud/common';
import { assertSafeSourceHost, assertValidSshPort, resolveSafeSourceHost } from './source-guard';

describe('source-guard', () => {
  it('rejects loopback and private IPv4 literals', async () => {
    await expect(resolveSafeSourceHost('127.0.0.1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('10.1.2.3')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('192.168.1.10')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('169.254.169.254')).rejects.toBeInstanceOf(AppError);
  });

  it('rejects reserved hostnames', async () => {
    await expect(resolveSafeSourceHost('localhost')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('metadata.google.internal')).rejects.toBeInstanceOf(
      AppError,
    );
  });

  it('pins a public IP literal as the dial address', async () => {
    await expect(resolveSafeSourceHost('8.8.8.8')).resolves.toEqual({
      host: '8.8.8.8',
      address: '8.8.8.8',
    });
  });

  it('allows private addresses only when explicitly enabled', async () => {
    await expect(resolveSafeSourceHost('10.1.2.3', { allowPrivate: true })).resolves.toEqual({
      host: '10.1.2.3',
      address: '10.1.2.3',
    });
  });

  it('rejects private and reserved IPv6 literals (SSRF)', async () => {
    await expect(resolveSafeSourceHost('::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('fe80::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('fc00::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('fd00::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('ff02::1')).rejects.toBeInstanceOf(AppError);
    // IPv4-mapped private address (::ffff:10.0.0.1)
    await expect(resolveSafeSourceHost('::ffff:10.0.0.1')).rejects.toBeInstanceOf(AppError);
  });

  it('accepts public IPv6 literals', async () => {
    await expect(resolveSafeSourceHost('2001:4860:4860::8888')).resolves.toEqual({
      host: '2001:4860:4860::8888',
      address: '2001:4860:4860::8888',
    });
  });

  it('keeps assertSafeSourceHost as a void wrapper', async () => {
    await expect(assertSafeSourceHost('8.8.8.8')).resolves.toBeUndefined();
  });

  it('validates SSH ports', () => {
    expect(() => assertValidSshPort(22)).not.toThrow();
    expect(() => assertValidSshPort(0)).toThrow(AppError);
    expect(() => assertValidSshPort(70000)).toThrow(AppError);
    expect(() => assertValidSshPort(22.5)).toThrow(AppError);
  });
});
