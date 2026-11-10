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
    await expect(resolveSafeSourceHost('metadata.google.internal')).rejects.toBeInstanceOf(AppError);
  });

  it('rejects IPv4-mapped IPv6 in dotted and hexadecimal forms', async () => {
    await expect(resolveSafeSourceHost('::ffff:10.0.0.1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('::ffff:a00:1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('::ffff:8.8.8.8')).resolves.toMatchObject({ address: '::ffff:8.8.8.8' });
  });

  it('rejects IPv6 non-global, documentation and transition ranges', async () => {
    await expect(resolveSafeSourceHost('fe80::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('fd00::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('2001:db8::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('2002:c000:0201::1')).rejects.toBeInstanceOf(AppError);
    await expect(resolveSafeSourceHost('2001:0000::1')).rejects.toBeInstanceOf(AppError);
  });

  it('allows a globally routable IPv6 literal', async () => {
    await expect(resolveSafeSourceHost('2606:4700:4700::1111')).resolves.toMatchObject({ address: '2606:4700:4700::1111' });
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
