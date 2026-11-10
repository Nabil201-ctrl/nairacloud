import { spawn } from 'child_process';
import { createReadStream, promises as fs } from 'fs';
import { dirname, join } from 'path';
import { aes256GcmDecrypt } from '@nairacloud/common';
import { shQuote } from './remote-paths';

export type NodeGuestNode = {
  id: string;
  ip?: string | null;
  sshPasswordEnc?: string | null;
  /** OpenSSH known_hosts content for this node, when available. */
  sshKnownHosts?: string | null;
};

const KNOWN_HOSTS_ROOT = '/var/lib/nairacloud/ssh-known-hosts';

/**
 * Execute commands on a destination node and inside its instance guest.
 *
 * Mirrors the provisioning service's sshpass + docker exec approach so the
 * migration worker does not need node-agent changes for this release.
 *
 * Host-key policy: never StrictHostKeyChecking=no or accept-new. The
 * destination node's host key must be registered in advance via
 * `node.sshKnownHosts` (verified out-of-band) and is pinned with
 * StrictHostKeyChecking=yes. A migration to a node without a registered host
 * key fails fast instead of trusting an unverified key on first connect.
 */
export class NodeGuest {
  private readonly ip: string;
  private readonly password: string;
  private readonly knownHostsPath: string;
  private readonly knownHostsSeed: string | null;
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
    const safeIp = this.ip.replace(/[^0-9a-fA-F.:]/g, '_');
    this.knownHostsPath = join(KNOWN_HOSTS_ROOT, `${safeIp}.known_hosts`);
    this.knownHostsSeed = node.sshKnownHosts?.trim() || null;
  }

  private async sshOpts(): Promise<string[]> {
    await fs.mkdir(dirname(this.knownHostsPath), { recursive: true });
    if (this.knownHostsSeed) {
      await fs.writeFile(this.knownHostsPath, `${this.knownHostsSeed.trim()}\n`, { mode: 0o600 });
      return [
        '-o',
        'StrictHostKeyChecking=yes',
        '-o',
        `UserKnownHostsFile=${this.knownHostsPath}`,
        '-o',
        'GlobalKnownHostsFile=/dev/null',
        '-o',
        'ConnectTimeout=20',
      ];
    }
    // The destination node's host key must be registered in advance
    // (sshKnownHosts on the node record, verified out-of-band). Never
    // accept an unverified key on first connect.
    if (!this.knownHostsSeed) {
      throw new Error(
        `destination node ${this.ip} has no registered SSH host key; register sshKnownHosts on the node record before migrating`,
      );
    }
    await fs.writeFile(this.knownHostsPath, `${this.knownHostsSeed.trim()}\n`, { mode: 0o600 });
    return [
      '-o',
      'StrictHostKeyChecking=yes',
      '-o',
      `UserKnownHostsFile=${this.knownHostsPath}`,
      '-o',
      'GlobalKnownHostsFile=/dev/null',
      '-o',
      'ConnectTimeout=20',
    ];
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
    const opts = await this.sshOpts();
    return new Promise<string>((resolve, reject) => {
      const child = spawn(
        '/usr/bin/sshpass',
        ['-e', 'ssh', ...opts, `root@${this.ip}`, command],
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
    const opts = await this.sshOpts();
    return new Promise<void>((resolve, reject) => {
      const child = spawn(
        '/usr/bin/sshpass',
        ['-e', 'ssh', ...opts, `root@${this.ip}`, command],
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
    const opts = await this.sshOpts();
    return new Promise<void>((resolve, reject) => {
      const child = spawn(
        '/usr/bin/sshpass',
        ['-e', 'ssh', ...opts, `root@${this.ip}`, command],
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
