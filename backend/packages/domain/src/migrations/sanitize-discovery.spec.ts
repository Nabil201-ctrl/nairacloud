import { sanitizeDiscoveryText } from './sanitize-discovery';

describe('sanitizeDiscoveryText', () => {
  it('redacts password-style assignments', () => {
    expect(sanitizeDiscoveryText('NODE_ENV=prod PASSWORD=s3cret TOKEN=abc123')).toContain(
      'PASSWORD=[REDACTED]',
    );
    expect(sanitizeDiscoveryText('TOKEN=abc123')).toBe('TOKEN=[REDACTED]');
  });

  it('redacts credentials in connection URLs', () => {
    const out = sanitizeDiscoveryText(
      'redis://default:supersecret@10.0.0.5:6379/0 postgres://u:p@db/app',
    );
    expect(out).toContain(':[REDACTED]@');
    expect(out).not.toContain('supersecret');
    expect(out).not.toMatch(/postgres:\/\/u:p@/);
  });

  it('redacts bearer tokens and truncates long strings', () => {
    const out = sanitizeDiscoveryText(
      `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${'a'.repeat(40)}.${'b'.repeat(40)} ${'x'.repeat(600)}`,
    );
    expect(out).toContain('[REDACTED]');
    expect(out.length).toBeLessThanOrEqual(501);
  });
});
