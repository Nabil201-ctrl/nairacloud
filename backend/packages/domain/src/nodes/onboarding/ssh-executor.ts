import { Client, type SFTPWrapper } from 'ssh2';
import { analyzeConsoleOutput } from './groq-console-observer';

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
 * Promise wrapper around ssh2 for outbound bootstrap & management connections.
 * Enables live stream monitoring with Groq AI observer to detect and auto-answer interactive prompts.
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

  exec(command: string, timeoutMs = 120_000, enableGroqObserver = true): Promise<ExecResult> {
    return new Promise((resolve, reject) => {
      const out: string[] = [];
      let code = -1;
      let promptTimer: NodeJS.Timeout | null = null;
      let handledPrompts = 0;

      const timer = setTimeout(() => {
        if (promptTimer) clearTimeout(promptTimer);
        this.conn.end();
        reject(new Error(`SSH exec timeout after ${timeoutMs}ms: ${command.slice(0, 80)}`));
      }, timeoutMs);

      this.conn.exec(
        command,
        { pty: true },
        (err, stream) => {
          if (err) {
            clearTimeout(timer);
            return reject(err);
          }

          const processChunk = (chunk: Buffer) => {
            const str = chunk.toString('utf8');
            out.push(str);

            if (enableGroqObserver && handledPrompts < 12) {
              if (promptTimer) clearTimeout(promptTimer);
              promptTimer = setTimeout(async () => {
                const currentBuffer = out.join('');
                try {
                  const decision = await analyzeConsoleOutput(currentBuffer);
                  if (decision.shouldInput && decision.inputText) {
                    handledPrompts++;
                    const sanitizedInput = decision.inputText.trim();
                    const logNote = `\n[groq-ai auto-input: ${sanitizedInput || 'ENTER'}]\n`;
                    out.push(logNote);
                    stream.write(decision.inputText);
                  }
                } catch {
                  /* continue */
                }
              }, 600);
            }
          };

          stream.on('data', processChunk);
          if (stream.stderr) stream.stderr.on('data', processChunk);

          stream.on('close', (exitCode: number) => {
            if (promptTimer) clearTimeout(promptTimer);
            clearTimeout(timer);
            code = exitCode ?? 0;
            resolve({ code, out: out.join('').trim() });
          });
          stream.on('error', (serr: Error) => {
            if (promptTimer) clearTimeout(promptTimer);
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