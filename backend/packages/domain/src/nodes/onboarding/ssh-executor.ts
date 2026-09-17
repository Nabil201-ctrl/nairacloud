import { Client, type SFTPWrapper } from 'ssh2';

export type SshConnectOptions = {
  host: string;
  port?: number;
  user: string;
  password?: string;
  privateKey?: string;
  timeoutMs?: number;
};

export type ExecResult = {
  code: number;
  out: string;
};

/**
 * Minimal promise wrapper around ssh2 for outbound bootstrap connections.
 * Opens one connection, runs shell commands, and writes files over SFTP.
 */
export class SshSession {
  private conn = new Client();
  private disconnected = false;

  connect(opts: SshConnectOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.conn.end();
        reject(new Error(`SSH connect timeout to ${opts.host}`));
      }, opts.timeoutMs ?? 30_000);

      this.conn.once('ready', () => {
        clearTimeout(timer);
        resolve();
      });
      this.conn.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });

      this.conn.connect({
        host: opts.host,
        port: opts.port ?? 22,
        username: opts.user,
        password: opts.password || undefined,
        privateKey: opts.privateKey || undefined,
        readyTimeout: opts.timeoutMs ?? 30_000,
        keepaliveInterval: 15_000,
      });
    });
  }

  exec(command: string, timeoutMs = 120_000): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      const out: string[] = [];
      let code = -1;
      const timer = setTimeout(() => {
        this.conn.end();
        reject(new Error(`SSH exec timeout after ${timeoutMs}ms: ${command.slice(0, 80)}`));
      }, timeoutMs);

      this.conn.exec(
        command,
        { pty: false },
        (err, stream) => {
          if (err) {
            clearTimeout(timer);
            return reject(err);
          }
          stream.on('data', (chunk: Buffer) => out.push(chunk.toString('utf8')));
          stream.stderr.on('data', (chunk: Buffer) => out.push(chunk.toString('utf8')));
          stream.on('close', (exitCode: number) => {
            clearTimeout(timer);
            code = exitCode ?? 0;
            resolve({ code, out: out.join('').trim() });
          });
          stream.on('error', (serr: Error) => {
            clearTimeout(timer);
            reject(serr);
          });
        },
      );
    });
  }

  /** Run a command and fail fast if it exits non-zero. */
  async mustExec(command: string, timeoutMs?: number): Promise<string> {
    const res = await this.exec(command, timeoutMs);
    if (res.code !== 0) {
      throw new Error(`SSH command failed (${res.code}): ${command}\n${res.out}`);
    }
    return res.out;
  }

  writeFile(remotePath: string, data: Buffer | string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.conn.sftp((err, sftp: SFTPWrapper) => {
        if (err) return reject(err);
        sftp.writeFile(remotePath, data, (werr) => {
          if (werr) return reject(werr);
          resolve();
        });
      });
    });
  }

  end(): void {
    if (!this.disconnected) {
      this.disconnected = true;
      this.conn.end();
    }
  }
}