import { Client, type SFTPWrapper } from 'ssh2';
import { createReadStream } from 'fs';
import type { Readable } from 'stream';

export type SshTransportOptions = {
  host: string;
  port?: number;
  username: string;
  password?: string;
  privateKey?: string;
  /** Expected SHA256 host-key fingerprint (base64, without the `SHA256:` prefix). */
  expectedHostKeyFingerprint?: string;
  timeoutMs?: number;
};

export type ExecResult = { code: number; stdout: string; stderr: string };

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_BUFFER_BYTES = 4 * 1024 * 1024;

/**
 * Minimal, dependency-light SSH transport used only by the migration feature.
 *
 * Deliberately does NOT use the onboarding console observer: migration commands
 * are fixed, non-interactive and must never be answered by an LLM. Credentials
 * are held only in memory for the lifetime of the connection.
 */
export class SshTransport {
  private client = new Client();
  private connected = false;
  private opts: SshTransportOptions | null = null;
  private capturedFingerprint: string | undefined;

  get hostKeyFingerprint(): string | undefined {
    return this.capturedFingerprint;
  }

  async connect(opts: SshTransportOptions): Promise<void> {
    this.opts = opts;
    this.connected = false;
    this.capturedFingerprint = undefined;
    this.client = new Client();

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        try {
          this.client.end();
        } catch {
          /* ignore */
        }
        reject(new Error(`SSH connect timeout to ${opts.host}`));
      }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

      this.client.once('ready', () => {
        clearTimeout(timer);
        this.connected = true;
        resolve();
      });
      this.client.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
      this.client.on('keyboard-interactive', (_name, _instructions, _lang, prompts, finish) => {
        finish(
          prompts.map((p) =>
            /password|passphrase/i.test(p.prompt) ? (opts.password ?? '') : opts.username,
          ),
        );
      });

      this.client.connect({
        host: opts.host,
        port: opts.port ?? 22,
        username: opts.username,
        password: opts.password || undefined,
        privateKey: opts.privateKey || undefined,
        tryKeyboard: true,
        readyTimeout: opts.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        keepaliveInterval: 15_000,
        keepaliveCountMax: 3,
        hostHash: 'sha256',
        hostVerifier: (hash: string) => {
          this.capturedFingerprint = hash;
          const expected = opts.expectedHostKeyFingerprint?.replace(/^SHA256:/, '');
          if (!expected) return true;
          return expected === hash;
        },
      });
    });
  }

  async exec(command: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<ExecResult> {
    this.assertConnected();
    return new Promise<ExecResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`SSH command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.client.exec(command, { pty: false }, (err, stream) => {
        if (err) {
          clearTimeout(timer);
          return reject(err);
        }
        const stdout: Buffer[] = [];
        const stderr: Buffer[] = [];
        let stdoutBytes = 0;
        let stderrBytes = 0;
        let settled = false;

        const finish = (code: number | null | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({
            code: code ?? 0,
            stdout: Buffer.concat(stdout).toString('utf8'),
            stderr: Buffer.concat(stderr).toString('utf8'),
          });
        };

        stream.on('data', (chunk: Buffer) => {
          if (stdoutBytes >= MAX_BUFFER_BYTES) return;
          stdoutBytes += chunk.length;
          stdout.push(chunk);
        });
        stream.stderr?.on('data', (chunk: Buffer) => {
          if (stderrBytes >= MAX_BUFFER_BYTES) return;
          stderrBytes += chunk.length;
          stderr.push(chunk);
        });
        stream.on('exit', (code: number | null) => finish(code));
        stream.on('close', (code: number | null) => finish(code));
        stream.on('error', (streamErr: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(streamErr);
        });
        stream.end();
      });
    });
  }

  async mustExec(command: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string> {
    const res = await this.exec(command, timeoutMs);
    if (res.code !== 0) {
      throw new Error(
        `SSH command failed (${res.code}): ${res.stderr || res.stdout || 'no output'}`.slice(
          0,
          800,
        ),
      );
    }
    return res.stdout;
  }

  /**
   * Run a command and stream its stdout into `onStdout`. Used to stream tar /
   * database dumps without buffering them fully in memory. If `inputFile` is
   * provided it is piped to the remote command's stdin.
   */
  async streamExec(
    command: string,
    options: {
      onStdout?: (chunk: Buffer) => void | Promise<void>;
      inputFile?: string;
      inputStream?: Readable;
      timeoutMs?: number;
      maxBytes?: number;
    } = {},
  ): Promise<ExecResult> {
    this.assertConnected();
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const maxBytes = options.maxBytes ?? MAX_BUFFER_BYTES;

    return new Promise<ExecResult>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`SSH stream command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.client.exec(command, { pty: false }, (err, stream) => {
        if (err) {
          clearTimeout(timer);
          return reject(err);
        }
        const stdout: Buffer[] = [];
        const stderr: Buffer[] = [];
        let stdoutBytes = 0;
        let stderrBytes = 0;

        const finish = (code: number | null | undefined) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({
            code: code ?? 0,
            stdout: Buffer.concat(stdout).toString('utf8'),
            stderr: Buffer.concat(stderr).toString('utf8'),
          });
        };

        stream.on('data', (chunk: Buffer) => {
          stdoutBytes += chunk.length;
          if (stdoutBytes > maxBytes) {
            try {
              stream.destroy();
            } catch {
              /* ignore */
            }
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(new Error(`SSH stream exceeded ${maxBytes} bytes`));
            }
            return;
          }
          if (options.onStdout) {
            void options.onStdout(chunk);
          } else {
            stdout.push(chunk);
          }
        });
        stream.stderr?.on('data', (chunk: Buffer) => {
          if (stderrBytes >= MAX_BUFFER_BYTES) return;
          stderrBytes += chunk.length;
          stderr.push(chunk);
        });
        stream.on('exit', (code: number | null) => finish(code));
        stream.on('close', (code: number | null) => finish(code));
        stream.on('error', (streamErr: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(streamErr);
        });

        if (options.inputFile) {
          const input = createReadStream(options.inputFile);
          input.on('error', (inputErr) => {
            try {
              stream.destroy();
            } catch {
              /* ignore */
            }
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(inputErr);
            }
          });
          input.pipe(stream);
        } else if (options.inputStream) {
          options.inputStream.pipe(stream);
        } else {
          stream.end();
        }
      });
    });
  }

  async writeFile(remotePath: string, data: Buffer | string): Promise<void> {
    this.assertConnected();
    await new Promise<void>((resolve, reject) => {
      this.client.sftp((err, sftp: SFTPWrapper) => {
        if (err) return reject(err);
        sftp.writeFile(remotePath, data, (writeErr) => {
          try {
            sftp.end();
          } catch {
            /* ignore */
          }
          if (writeErr) reject(writeErr);
          else resolve();
        });
      });
    });
  }

  dispose(): void {
    if (!this.connected) return;
    this.connected = false;
    try {
      this.client.end();
    } catch {
      /* ignore */
    }
  }

  private assertConnected(): void {
    if (!this.connected) throw new Error('SSH transport is not connected');
  }
}
