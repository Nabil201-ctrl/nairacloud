import { ScrubbedLoggerService } from './scrubbed-logger.service';
import { LoggerService } from '@nestjs/common';

class MockLogger implements LoggerService {
  logs: string[] = [];
  errors: string[] = [];
  warns: string[] = [];
  debugs: string[] = [];
  verboses: string[] = [];

  log(message: any, ...optionalParams: any[]) {
    this.logs.push(JSON.stringify([message, ...optionalParams]));
  }
  error(message: any, trace?: string, ...optionalParams: any[]) {
    this.errors.push(JSON.stringify([message, trace, ...optionalParams]));
  }
  warn(message: any, ...optionalParams: any[]) {
    this.warns.push(JSON.stringify([message, ...optionalParams]));
  }
  debug(message: any, ...optionalParams: any[]) {
    this.debugs.push(JSON.stringify([message, ...optionalParams]));
  }
  verbose(message: any, ...optionalParams: any[]) {
    this.verboses.push(JSON.stringify([message, ...optionalParams]));
  }
}

describe('ScrubbedLoggerService', () => {
  let mockLogger: MockLogger;
  let scrubbedLogger: ScrubbedLoggerService;

  beforeEach(() => {
    mockLogger = new MockLogger();
    scrubbedLogger = new ScrubbedLoggerService(mockLogger);
  });

  it('scrubs bearer tokens in log messages', () => {
    scrubbedLogger.log('User authenticated with Bearer abc123def456ghi789jkl');
    expect(mockLogger.logs[0]).toContain('Bearer ***REDACTED***');
  });

  it('scrubs JWT tokens in log messages', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    scrubbedLogger.log(`Token: ${jwt}`);
    expect(mockLogger.logs[0]).toContain('eyJ***REDACTED***');
  });

  it('scrubs HMAC signatures', () => {
    const hmac = 'a1b2c3d4e5f67890123456789012345678901234567890123456789012345678';
    scrubbedLogger.log(`Signature: ${hmac}`);
    expect(mockLogger.logs[0]).toContain('***HMAC***');
  });

  it('scrubs passwords in object parameters', () => {
    scrubbedLogger.log('User login', { username: 'john', password: 'supersecret123' });
    expect(mockLogger.logs[0]).toContain('***REDACTED***');
    expect(mockLogger.logs[0]).not.toContain('supersecret123');
  });

  it('scrubs API keys in nested objects', () => {
    scrubbedLogger.log('API call', {
      config: { apiKey: 'abc123def456ghi789', url: 'https://api.example.com' },
    });
    expect(mockLogger.logs[0]).toContain('***REDACTED***');
    expect(mockLogger.logs[0]).not.toContain('abc123def456ghi789');
  });

  it('scrubs credit card numbers', () => {
    scrubbedLogger.log('Payment', { card: '4111 1111 1111 1111' });
    expect(mockLogger.logs[0]).toContain('***CARD***');
  });

  it('scrubs database URLs with credentials', () => {
    scrubbedLogger.log('DB connect', 'mongodb://user:pass@host:27017/db');
    expect(mockLogger.logs[0]).toContain('mongodb://***:***@host:27017/db');
  });

  it('scrubs SSH public keys', () => {
    scrubbedLogger.log('Key added', 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQC...');
    expect(mockLogger.logs[0]).toContain('ssh-rsa ***REDACTED***');
  });

  it('scrubs in error method', () => {
    scrubbedLogger.error('Auth failed', 'stack trace', { token: 'Bearer secret123' });
    expect(mockLogger.errors[0]).toContain('***REDACTED***');
  });

  it('scrubs in warn method', () => {
    scrubbedLogger.warn('Suspicious activity', { apiKey: 'AKIAIOSFODNN7EXAMPLE' });
    expect(mockLogger.warns[0]).toContain('***REDACTED***');
  });

  it('scrubs in debug method', () => {
    scrubbedLogger.debug('Debug info', { secret: 'mysecret' });
    expect(mockLogger.debugs[0]).toContain('***REDACTED***');
  });

  it('scrubs in verbose method', () => {
    scrubbedLogger.verbose('Verbose info', { password: 'pwd123' });
    expect(mockLogger.verboses[0]).toContain('***REDACTED***');
  });

  it('preserves non-sensitive data', () => {
    scrubbedLogger.log('User action', { userId: '123', action: 'login', timestamp: Date.now() });
    expect(mockLogger.logs[0]).toContain('123');
    expect(mockLogger.logs[0]).toContain('login');
  });

  it('handles logger without debug/verbose methods', () => {
    const minimalLogger: LoggerService = {
      log: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
    };
    const scrubbed = new ScrubbedLoggerService(minimalLogger);
    expect(() => scrubbed.debug('test')).not.toThrow();
    expect(() => scrubbed.verbose('test')).not.toThrow();
  });
});
