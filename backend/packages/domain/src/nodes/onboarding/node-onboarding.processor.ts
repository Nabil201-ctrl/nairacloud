import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import {
  JOBS,
  QUEUES,
  aes256GcmDecrypt,
} from '@nairacloud/common';
import { NodeStatus, PrismaService } from '@nairacloud/prisma';
import { RealtimePublisher } from '../../realtime/realtime.publisher';
import { AlertsService } from '../../alerts/alerts.service';
import { SshSession, type ExecResult } from './ssh-executor';
import { pushCommandLog, type CommandLogEntry } from './command-log';

type OnboardJob = { nodeId: string };

const AGENT_VERSION = '0.1.0';

type BootstrapImage = {
  logical: string;
  base: string;
  tag: string;
  install: string;
};

const BOOTSTRAP_IMAGES: BootstrapImage[] = [
  { logical: 'ubuntu-22.04', base: 'ubuntu:22.04', tag: 'nairacloud/bootstrap:ubuntu-22.04', install: 'apt-get' },
  { logical: 'ubuntu-24.04', base: 'ubuntu:24.04', tag: 'nairacloud/bootstrap:ubuntu-24.04', install: 'apt-get' },
  { logical: 'debian-12', base: 'debian:12', tag: 'nairacloud/bootstrap:debian-12', install: 'apt-get' },
  { logical: 'almalinux-9', base: 'almalinux:9', tag: 'nairacloud/bootstrap:almalinux-9', install: 'dnf' },
];

const ENTRYPOINT_SH = `#!/bin/sh
set -e
mkdir -p /root/.ssh && chmod 700 /root/.ssh
if [ -n "$SSH_PUBLIC_KEY" ]; then
  printf '%s\\n' "$SSH_PUBLIC_KEY" > /root/.ssh/authorized_keys
  chmod 600 /root/.ssh/authorized_keys
fi
exec /usr/sbin/sshd -D
`;

function bootstrapDockerfile(img: BootstrapImage): string {
  const pkg =
    img.install === 'dnf'
      ? 'RUN dnf -y install openssh-server && dnf clean all'
      : 'RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y openssh-server && rm -rf /var/lib/apt/lists/* && mkdir -p /run/sshd';
  return [
    `FROM ${img.base}`,
    pkg,
    'COPY entrypoint.sh /entrypoint.sh',
    'RUN chmod +x /entrypoint.sh',
    'EXPOSE 22',
    'ENTRYPOINT ["/entrypoint.sh"]',
    '',
  ].join('\n');
}

function systemdUnit(cfg: Record<string, string>): string {
  const env = Object.entries(cfg)
    .map(([k, v]) => `Environment=${k}=${v}`)
    .join('\n');
  return [
    '[Unit]',
    'Description=NairaCloud node agent',
    'After=docker.service network-online.target',
    'Wants=docker.service',
    '',
    '[Service]',
    'Type=simple',
    'Restart=always',
    'RestartSec=5',
    'WorkingDirectory=/opt/nairacloud',
    env,
    'ExecStart=/usr/local/bin/nairacloud-node-agent',
    '',
    '[Install]',
    'WantedBy=multi-user.target',
    '',
  ].join('\n');
}

@Processor(QUEUES.NODE_ONBOARDING)
export class NodeOnboardingProcessor extends WorkerHost {
  private readonly logger = new Logger(NodeOnboardingProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
    private readonly alerts: AlertsService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async process(job: Job<OnboardJob>): Promise<{ ok: boolean; ip?: string }> {
    const node = await this.prisma.node.findUnique({ where: { id: job.data.nodeId } });
    if (!node) throw new Error(`onboard job: node ${job.data.nodeId} not found`);
    const session = new SshSession();
    const log: CommandLogEntry[] = [];
    const record = async (cmd: string, timeoutMs?: number) => {
      try {
        const r = await session.exec(cmd, timeoutMs);
        log.push({ at: new Date().toISOString(), stage: 'onboard', cmd, out: r.out.trim(), code: r.code });
        return r;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.push({ at: new Date().toISOString(), stage: 'onboard', cmd, out: msg, code: -1 });
        throw err;
      }
    };
    const exec = (cmd: string, timeoutMs?: number) => session.exec(cmd, timeoutMs);
    const mustExec = async (cmd: string, timeoutMs?: number) => {
      const r = await record(cmd, timeoutMs);
      if (r.code !== 0) throw new Error(`SSH command failed (${r.code}): ${cmd}\n${r.out}`);
      return r.out;
    };

    try {
      const encKey = this.config.get<string>('ONBOARD_ENC_KEY', '');
      const password = node.sshPasswordEnc ? aes256GcmDecrypt(node.sshPasswordEnc, encKey) : undefined;
      const privateKey = node.sshKeyPrivateEnc ? aes256GcmDecrypt(node.sshKeyPrivateEnc, encKey) : undefined;
      const agentHmacSecret = node.agentHmacSecret
        ? aes256GcmDecrypt(node.agentHmacSecret, encKey)
        : this.config.getOrThrow<string>('AGENT_HMAC_SECRET');

      const host = node.ip as string;
      this.logger.log(`onboarding node=${node.name} host=${host}`);

      await session.connect({
        host,
        port: node.sshPort ?? 22,
        user: node.sshUser ?? 'root',
        password,
        privateKey,
        timeoutMs: 30_000,
      });

      await this.installPrereqs(exec, mustExec);
      const binary = this.resolveAgentBinary();
      await mustExec('mkdir -p /opt/nairacloud');
      await session.writeFile('/opt/nairacloud/node-agent', binary);
      await mustExec('install -m 0755 /opt/nairacloud/node-agent /usr/local/bin/nairacloud-node-agent');

      const controlPlaneUrl =
        this.config.get<string>('CONTROL_PLANE_URL') ??
        this.config.get<string>('APP_URL') ??
        'https://api.nairacloud.xyz';

      const unit = systemdUnit({
        CONTROL_PLANE_URL: controlPlaneUrl,
        AGENT_HMAC_SECRET: agentHmacSecret,
        NODE_NAME: node.name,
        NODE_PROVIDER: node.provider,
        NODE_REGION: node.region,
        TOTAL_CPU: String(node.totalCpu),
        TOTAL_RAM_MB: String(node.totalRamMb),
        TOTAL_STORAGE_GB: String(node.totalStorageGb),
        RESERVED_CPU: String(node.reservedCpu),
        RESERVED_RAM_MB: String(node.reservedRamMb),
        RESERVED_STORAGE_GB: String(node.reservedStorageGb),
        IMAGE_UBUNTU_2204: 'nairacloud/bootstrap:ubuntu-22.04',
        IMAGE_UBUNTU_2404: 'nairacloud/bootstrap:ubuntu-24.04',
        IMAGE_DEBIAN_12: 'nairacloud/bootstrap:debian-12',
        IMAGE_ALMALINUX_9: 'nairacloud/bootstrap:almalinux-9',
        SSH_PORT_START: '22000',
        HEARTBEAT_SECONDS: '15',
      });
      await session.writeFile('/etc/systemd/system/nairacloud-agent.service', unit);

      this.openAgentPort(exec);

      if (this.config.get<boolean>('NODE_ONBOARD_BUILD_IMAGES', true) !== false) {
        await this.buildBootstrapImages(session, exec, mustExec);
      }

      await mustExec('systemctl daemon-reload && systemctl enable --now nairacloud-agent', 60_000);
      await exec('sleep 4', 15_000);

      const health = await mustExec('curl -fsS http://127.0.0.1:8443/agent/v1/health', 30_000);
      await mustExec('curl -fsS http://127.0.0.1:8443/agent/v1/capacity', 30_000);
      const hostname = (await exec('hostname')).out.trim();

      const nodeNow = await this.prisma.node.findUnique({ where: { id: node.id } });
      const keepStatus =
        nodeNow?.status === NodeStatus.PROVISIONING || nodeNow?.status === NodeStatus.FAILED
          ? NodeStatus.ONLINE
          : (nodeNow?.status ?? NodeStatus.ONLINE);

      await this.prisma.node.update({
        where: { id: node.id },
        data: {
          ip: host,
          agentUrl: `http://${host}:8443`,
          agentVersion: AGENT_VERSION,
          hostname: hostname || null,
          onboardedAt: new Date(),
          onboardError: null,
          commandLog: pushCommandLog(node.commandLog, ...log),
          status: keepStatus,
        },
      });
      await this.realtime.nodeStatus(node.id, keepStatus);
      await this.alerts.admin('node.onboarded', `Node ${node.name} (${host}) onboarded`, { nodeId: node.id });
      this.logger.log(`node ${node.name} online. health=${health.slice(0, 120)}`);

      return { ok: true, ip: host };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`onboard failed node=${node.name} host=${node.ip}: ${msg}`);
      const attempts = job.opts?.attempts ?? 3;
      const summary = msg.slice(0, 1000);
      if (job.attemptsMade >= attempts - 1) {
        await this.prisma.node.update({
          where: { id: node.id },
          data: { status: NodeStatus.FAILED, onboardError: summary },
        });
        await this.realtime.nodeStatus(node.id, NodeStatus.FAILED);
        await this.alerts.admin('node.onboard_failed', `Node ${node.name} onboarding failed`, {
          nodeId: node.id,
          error: summary,
        });
      } else {
        await this.prisma.node.update({
          where: { id: node.id },
          data: { onboardError: summary },
        });
      }
      throw err;
    } finally {
      session.end();
    }
  }

  private resolveAgentBinary(): Buffer {
    const candidates = [
      this.config.get<string>('NODE_AGENT_BINARY_PATH') ?? '',
      '/usr/local/bin/nairacloud-node-agent',
      join(process.cwd(), 'apps/node-agent/bin/node-agent'),
      join(process.cwd(), 'backend/apps/node-agent/bin/node-agent'),
    ].filter(Boolean);
    for (const p of candidates) {
      if (existsSync(p)) return readFileSync(p);
    }
    throw new Error(
      `node-agent binary not found (tried: ${candidates.join(', ')}). Rebuild the backend image with the agent payload.`,
    );
  }

private async installPrereqs(
    exec: (cmd: string, timeoutMs?: number) => Promise<ExecResult>,
    mustExec: (cmd: string, timeoutMs?: number) => Promise<string>,
  ): Promise<void> {
    const curlCheck = await exec('curl --version');
    if (curlCheck.code !== 0) {
      await mustExec('apt-get update && apt-get install -y curl', 300_000);
    }
    const dockerCheck = await exec('docker --version');
    if (dockerCheck.code !== 0) {
      this.logger.log('docker missing — installing via get.docker.com');
      await exec('curl -fsSL https://get.docker.com | sh', 600_000);
      if ((await exec('docker --version')).code !== 0) {
        await exec('dnf config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo', 60_000);
        await mustExec('dnf -y install docker-ce docker-ce-cli containerd.io', 600_000);
      }
    }
    if ((await exec('systemctl is-active docker')).out !== 'active') {
      await mustExec('systemctl enable --now docker', 60_000);
    }
  }

  private async openAgentPort(
    exec: (cmd: string, timeoutMs?: number) => Promise<ExecResult>,
  ): Promise<void> {
    await exec(
      "(ufw status | grep -q 'Status: active') && ufw allow 8443/tcp",
      30_000,
    );
    await exec(
      'command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --permanent --add-port=8443/tcp && firewall-cmd --reload',
      30_000,
    );
  }

  private async buildBootstrapImages(
    session: SshSession,
    exec: (cmd: string, timeoutMs?: number) => Promise<ExecResult>,
    mustExec: (cmd: string, timeoutMs?: number) => Promise<string>,
  ): Promise<void> {
    for (const img of BOOTSTRAP_IMAGES) {
      const dir = `/opt/nairacloud/bootstrap/${img.logical}`;
      this.logger.log(`node: building ${img.tag}`);
      await mustExec(`mkdir -p ${dir}`);
      await session.writeFile(`${dir}/Dockerfile`, bootstrapDockerfile(img));
      await session.writeFile(`${dir}/entrypoint.sh`, ENTRYPOINT_SH);
      await mustExec(`docker build -q -t ${img.tag} ${dir}`, 900_000);
    }
  }
}