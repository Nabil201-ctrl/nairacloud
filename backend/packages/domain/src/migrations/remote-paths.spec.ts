import { AppError } from '@nairacloud/common';
import {
  assertSafeDestinationPath,
  assertSafeSourcePath,
  relativeToRoot,
  safeSlug,
  shQuote,
} from './remote-paths';

describe('remote-paths', () => {
  it('quotes shell values safely', () => {
    expect(shQuote("it's")).toBe("'it'\\''s'");
    expect(shQuote('a b')).toBe("'a b'");
  });

  it('accepts paths under allowed roots and normalises them', () => {
    expect(assertSafeSourcePath('/var/www/app/')).toBe('/var/www/app');
    expect(assertSafeSourcePath('/home/deploy/site')).toBe('/home/deploy/site');
  });

  it('rejects traversal, relative paths and control characters', () => {
    expect(() => assertSafeSourcePath('/var/www/../../etc/passwd')).toThrow(AppError);
    expect(() => assertSafeSourcePath('var/www/app')).toThrow(AppError);
    expect(() => assertSafeSourcePath('/var/www/app\nrm -rf /')).toThrow(AppError);
    expect(() => assertSafeSourcePath('/tmp/evil')).toThrow(AppError);
  });

  it('restricts destination paths to the migration roots', () => {
    expect(assertSafeDestinationPath('/opt/nairacloud/migrated/m1/app')).toBe(
      '/opt/nairacloud/migrated/m1/app',
    );
    expect(() => assertSafeDestinationPath('/etc/passwd')).toThrow(AppError);
  });

  it('computes relative paths and safe slugs', () => {
    expect(relativeToRoot('/var/www/app', '/var/www/app/src/index.js')).toBe('src/index.js');
    expect(relativeToRoot('/var/www/app', '/var/www/app')).toBe('.');
    expect(() => relativeToRoot('/var/www/app', '/var/www/other')).toThrow(AppError);
    expect(safeSlug('My App / v2')).toBe('my-app-v2');
  });
});
