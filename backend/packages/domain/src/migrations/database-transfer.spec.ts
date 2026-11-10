import { AppError } from '@nairacloud/common';
import {
  dumpCommand,
  localDatabaseUrl,
  parseDatabaseUrl,
  readEnvValue,
  restoreCommand,
  rewriteEnvValue,
} from './database-transfer';

describe('database-transfer', () => {
  it('parses postgres and mysql URLs', () => {
    const pg = parseDatabaseUrl('postgres://app:p%40ss@db.example.com:5433/shop');
    expect(pg).toEqual({
      engine: 'postgresql',
      host: 'db.example.com',
      port: 5433,
      username: 'app',
      password: 'p@ss',
      database: 'shop',
    });
    const my = parseDatabaseUrl('mysql://root:secret@127.0.0.1:3306/app');
    expect(my.engine).toBe('mysql');
    expect(my.port).toBe(3306);
  });

  it('rejects invalid URLs and missing database names', () => {
    expect(() => parseDatabaseUrl('not a url')).toThrow(AppError);
    expect(() => parseDatabaseUrl('postgres://user:pass@host:5432')).toThrow(AppError);
  });

  it('rewrites only the matching env key', () => {
    const input = 'A=1\nDATABASE_URL=postgres://old\nB=2\n';
    expect(rewriteEnvValue(input, 'DATABASE_URL', 'postgres://new')).toBe(
      'A=1\nDATABASE_URL=postgres://new\nB=2\n',
    );
    expect(rewriteEnvValue('A=1', 'B', '2')).toBe('A=1\nB=2\n');
    expect(readEnvValue('DATABASE_URL="postgres://x"\n', 'DATABASE_URL')).toBe('postgres://x');
  });

  it('builds local URLs without leaking raw passwords into the URL structure', () => {
    const conn = parseDatabaseUrl('postgres://app:p%40ss@db:5432/shop');
    expect(localDatabaseUrl(conn)).toBe('postgres://app:p%40ss@127.0.0.1:5432/shop');
  });

  it('builds dump and restore commands with quoted values', () => {
    const conn = parseDatabaseUrl("postgres://app:it's@db:5432/shop");
    expect(dumpCommand(conn)).toContain('pg_dump');
    expect(dumpCommand(conn)).toContain("PGPASSWORD='it'\\''s'");
    expect(restoreCommand(conn, 'i1')).toContain('nc-i1-postgres');
    const mysql = parseDatabaseUrl('mysql://root:pw@db:3306/app');
    expect(dumpCommand(mysql)).toContain('mysqldump');
    expect(restoreCommand(mysql, 'i1')).toContain('nc-i1-mysql');
  });
});
