import { spawn } from 'child_process';
import { createReadStream } from 'fs';
import { aes256GcmDecrypt } from '@nairacloud/common';
import { shQuote } from './remote-paths';

export type NodeGuestNode = {
  id: string;
  ip?: string | null;
  sshPasswordEnc?: string | null;
};

const SSH_OPTS = ['-o', 'StrictHostKeyChecking=no', '-o', 'ConnectTimeout=20'];

/**
 * Execute commands on a destination node and inside its instance guest.
 *
 * Mirrors the provisioning service's sshpass + docker exec approach so the
 * migration worker does not need node-agent changes for this release.
 */
export class NodeGuest {
  private readonly ip: string;
  private readonly password: string;
  readonly container: string;

  constructor(
    node: NodeGuestNode,
    instanceId: string,
    private readonly encKey: string,
  ) {
    if (!node.ip) throw new Error('destination node has no IP address');
    if (!node.sshPasswordEnc || !encKey)
      throw new Error('destination node SSH credentials missing');
    this.ip = node.ip;
    this.password = aes256GcmDecrypt(String(node.sshPasswordEnc), encKey);
    this.container = `nc-${instanceId}`;
  }

  /** Run a command on the node host. */
  async execOnNode(script: string, timeoutMs = 120_000): Promise<string> {
    return this.ssh(`bash -c ${shQuote(script)}`, timeoutMs);
  }

  /** Run a shell script inside the destination guest. */
  async execInGuest(script: string, timeoutMs = 300_000): Promise<string> {
    return this.ssh(`docker exec ${shQuote(this.container)} sh -c ${shQuote(script)}`, timeoutMs);
  }

  async mkdirGuest(path: string): Promise<void> {
    await this.execInGuest(`mkdir -p ${shQuote(path)}`);
  }

  /** Write a file inside the guest with owner-only permissions. */
  async writeGuestFile(path: string, content: string | Buffer): Promise<void> {
    await this.sshWithInput(
      `docker exec -i ${shQuote(this.container)} sh -c ${shQuote(
        `umask 077; cat > ${shQuote(path)} && chmod 600 ${shQuote(path)}`,
      )}`,
      Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8'),
      60_000,
    );
  }

  /** Stream a local archive into the guest and extract it under `remoteDir`. */
  async extractArchiveInGuest(
    remoteDir: string,
    archivePath: string,
    maxBytes: number,
    timeoutMs = 15 * 60_000,
  ): Promise<void> {
    await this.streamFile(
      `docker exec -i ${shQuote(this.container)} tar xzf - -C ${shQuote(remoteDir)}`,
      archivePath,
      maxBytes,
      timeoutMs,
    );
  }

  /** Pipe a local file into a command running on the node host. */
  async streamFileToNode(
    command: string,
    localPath: string,
    maxBytes: number,
    timeoutMs = 15 * 60_000,
  ): Promise<void> {
    await this.streamFile(command, localPath, maxBytes, timeoutMs);
  }

  private async ssh(command: string, timeoutMs: number): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const child = spawn(
        '/usr/bin/sshpass',
        ['-e', 'ssh', ...SSH_OPTS, `root@${this.ip}`, command],
        {
          env: { ...process.env, SSHPASS: this.password },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      const out: Buffer[] = [];
      const err: Buffer[] = [];
      let errBytes = 0;
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`node command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
      child.stderr.on('data', (chunk: Buffer) => {
        if (errBytes < 16_384) {
          err.push(chunk);
          errBytes += chunk.length;
        }
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        const stderr = Buffer.concat(err).toString('utf8').trim();
        if (code !== 0) {
          reject(
            new Error(`node command failed (${code}): ${stderr || 'no output'}`.slice(0, 1000)),
          );
          return;
        }
        resolve(Buffer.concat(out).toString('utf8'));
      });
    });
  }

  private async sshWithInput(command: string, input: Buffer, timeoutMs: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const child = spawn(
        '/usr/bin/sshpass',
        ['-e', 'ssh', ...SSH_OPTS, `root@${this.ip}`, command],
        {
          env: { ...process.env, SSHPASS: this.password },
          stdio: ['pipe', 'ignore', 'pipe'],
        },
      );
      const err: Buffer[] = [];
      let errBytes = 0;
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`node command timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      child.stderr.on('data', (chunk: Buffer) => {
        if (errBytes < 16_384) {
          err.push(chunk);
          errBytes += chunk.length;
        }
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        const stderr = Buffer.concat(err).toString('utf8').trim();
        if (code !== 0) {
          reject(
            new Error(`node command failed (${code}): ${stderr || 'no output'}`.slice(0, 1000)),
          );
          return;
        }
        resolve();
      });
      child.stdin.end(input);
    });
  }

  private async streamFile(
    command: string,
    localPath: string,
    maxBytes: number,
    timeoutMs: number,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const child = spawn(
        '/usr/bin/sshpass',
        ['-e', 'ssh', ...SSH_OPTS, `root@${this.ip}`, command],
        {
          env: { ...process.env, SSHPASS: this.password },
          stdio: ['pipe', 'ignore', 'pipe'],
        },
      );
      const input = createReadStream(localPath);
      let sent = 0;
      let settled = false;
      const err: Buffer[] = [];
      let errBytes = 0;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGKILL');
        input.destroy();
        reject(new Error(`transfer timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      child.stderr.on('data', (chunk: Buffer) => {
        if (errBytes < 16_384) {
          err.push(chunk);
          errBytes += chunk.length;
        }
      });
      input.on('data', (chunk: Buffer | string) => {
        sent += Buffer.byteLength(chunk);
        if (sent > maxBytes) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          child.kill('SIGKILL');
          input.destroy();
          reject(new Error(`transfer exceeded ${maxBytes} bytes`));
        }
      });
      input.on('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        child.kill('SIGKILL');
        reject(e);
      });
      child.on('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        input.destroy();
        reject(e);
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const stderr = Buffer.concat(err).toString('utf8').trim();
        if (code !== 0) {
          reject(new Error(`transfer failed (${code}): ${stderr || 'no output'}`.slice(0, 1000)));
          return;
        }
        resolve();
      });
      input.pipe(child.stdin);
    });
  }
}
