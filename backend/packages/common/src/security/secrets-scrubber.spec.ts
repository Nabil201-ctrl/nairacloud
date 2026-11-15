import { SecretsScrubber, ScrubbingLogger, createScrubbingLogger } from './secrets-scrubber';

describe('SecretsScrubber', () => {
  let scrubber: SecretsScrubber;

  beforeEach(() => {
    scrubber = new SecretsScrubber();
  });

  it('scrubs bearer tokens', () => {
    expect(scrubber.scrub('Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')).toContain(
      'Bearer ***REDACTED***',
    );
    expect(scrubber.scrub('Bearer abc123def456ghi789jkl')).toBe('Bearer ***REDACTED***');
  });

  it('scrubs JWT tokens', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    expect(scrubber.scrub(`token=${jwt}`)).toContain('eyJ***REDACTED***');
  });

  it('scrubs HMAC signatures (64+ hex chars)', () => {
    // 64 hex chars (32 bytes)
    const hmac = 'a1b2c3d4e5f67890123456789012345678901234567890123456789012345678';
    expect(scrubber.scrub(`signature=${hmac}`)).toContain('***HMAC***');
  });

  it('scrubs AWS keys', () => {
    expect(scrubber.scrub('AKIAIOSFODNN7EXAMPLE')).toBe('***AWS_KEY***');
  });

  it('scrubs private keys', () => {
    const pem = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQD...
-----END PRIVATE KEY-----`;
    expect(scrubber.scrub(pem)).toContain('***REDACTED***');
  });

  it('scrubs credit card numbers', () => {
    expect(scrubber.scrub('Card: 4111 1111 1111 1111')).toContain('***CARD***');
    expect(scrubber.scrub('4111-1111-1111-1111')).toContain('***CARD***');
  });

  it('scrubs SSN', () => {
    expect(scrubber.scrub('SSN: 123-45-6789')).toContain('***-**-****');
  });

  it('scrubs database URLs with credentials', () => {
    expect(scrubber.scrub('mongodb://user:pass@host:27017/db')).toBe(
      'mongodb://***:***@host:27017/db',
    );
    expect(scrubber.scrub('postgres://user:secret@localhost/db')).toBe(
      'postgres://***:***@localhost/db',
    );
  });

  it('scrubs connection string passwords', () => {
    expect(scrubber.scrub('password=mysecret123&other=value')).toContain('password=***REDACTED***');
  });

  it('scrubs SSH public keys', () => {
    expect(scrubber.scrub('ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQC...')).toContain(
      'ssh-rsa ***REDACTED***',
    );
  });

  it('scrubs sensitive object keys', () => {
    const obj = {
      username: 'john',
      password: 'supersecret123',
      apiKey: 'abc123def456ghi789',
      nested: { token: 'bearer_token_here' },
    };
    const scrubbed = scrubber.scrubObject(obj);
    expect(scrubbed.username).toBe('john');
    expect(scrubbed.password).toBe('***REDACTED***');
    expect(scrubbed.apiKey).toBe('***REDACTED***');
    expect(scrubbed.nested.token).toBe('***REDACTED***');
  });

  it('handles null/undefined', () => {
    expect(scrubber.scrubObject(null)).toBeNull();
    expect(scrubber.scrubObject(undefined)).toBeUndefined();
    expect(scrubber.scrub(null as any)).toBeNull();
  });

  it('preserves non-sensitive data', () => {
    const obj = { name: 'test', count: 5, active: true };
    expect(scrubber.scrubObject(obj)).toEqual(obj);
  });

  it('scrubs arrays recursively', () => {
    const arr = [{ password: 'secret1' }, { token: 'abc123' }];
    const scrubbed = scrubber.scrubObject(arr);
    expect(scrubbed[0].password).toBe('***REDACTED***');
    expect(scrubbed[1].token).toBe('***REDACTED***');
  });

  it('handles circular references without overflowing the stack', () => {
    const err: Record<string, unknown> = { message: 'boom', password: 'secret1' };
    err.self = err;
    err.parent = { child: err };

    const scrubbed = scrubber.scrubObject(err) as Record<string, any>;
    expect(scrubbed.message).toBe('boom');
    expect(scrubbed.password).toBe('***REDACTED***');
    expect(scrubbed.self).toBe('[Circular]');
    expect(scrubbed.parent.child).toBe('[Circular]');
  });

  it('truncates very deeply nested objects', () => {
    let deep: Record<string, unknown> = { value: 'bottom' };
    for (let i = 0; i < 50; i += 1) deep = { next: deep };

    expect(() => scrubber.scrubObject(deep)).not.toThrow();
    expect(JSON.stringify(scrubber.scrubObject(deep))).toContain('[Truncated]');
  });
});

describe('ScrubbingLogger', () => {
  let logger: ScrubbingLogger;

  beforeEach(() => {
    logger = createScrubbingLogger('TestContext');
  });

  it('instantiates without error', () => {
    expect(logger).toBeInstanceOf(ScrubbingLogger);
    expect(logger.getNestLogger()).toBeDefined();
  });

  it('exposes NestJS logger for advanced config', () => {
    const nestLogger = logger.getNestLogger();
    expect(typeof nestLogger.log).toBe('function');
    expect(typeof nestLogger.error).toBe('function');
    expect(typeof nestLogger.warn).toBe('function');
  });
});
