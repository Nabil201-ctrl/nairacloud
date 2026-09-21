import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { AppError, JOBS, QUEUES, aes256GcmEncrypt, randomToken } from '@nairacloud/common';
import { NodeStatus, PrismaService } from '@nairacloud/prisma';
import { RealtimePublisher, ProbeProgressData } from '../../realtime/realtime.publisher';
import { AlertsService } from '../../alerts/alerts.service';
import { OnboardNodeDto } from './onboard-node.dto';
import { ProbeNodeDto } from './probe-node.dto';
import { SshSession } from './ssh-executor';
import { pushCommandLog, type CommandLogEntry } from './command-log';

const DEFAULT_CAPACITY = {
  totalCpu: 8,
  totalRamMb: 32_768,
  totalStorageGb: 500,
  reservedCpu: 1,
  reservedRamMb: 4_096,
  reservedStorageGb: 50,
} as const;

type ProbeStep = { cmd: string; out: string; code: number };

type ProbeResult = {
  ip: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  os?: string;
  arch?: string;
  dockerInstalled: boolean;
  containers: { id: string; name: string; image: string; status: string }[];
  useCase?: string;
  plans?: { label: string; slices: { cpu: number; ramMb: number; storageGb: number }[] }[];
  transcript: ProbeStep[];
};

const DOCKER_PS =
  "docker ps -a --format '{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}'";

@Injectable()

export class NodeOnboardingService {
  private readonly logger = new Logger(NodeOnboardingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimePublisher,
    private readonly alerts: AlertsService,
    @InjectQueue(QUEUES.NODE_ONBOARDING) private readonly queue: Queue,
  ) {}

  async onboard(dto: OnboardNodeDto) {
    const existing = await this.prisma.node.findUnique({ where: { name: dto.name } });
    const active =
      existing &&
      (existing.status === NodeStatus.PROVISIONING);
    if (active) throw new AppError('NODE_EXISTS', 'Node already onboarded', 409);
    if (!dto.sshPassword && !dto.sshPrivateKey) {
      throw new AppError('VALIDATION_ERROR', 'Provide an sshPassword or an sshPrivateKey', 400);
    }
    const agentHmac = randomToken(32);
    const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
    if (!encKey) throw new AppError('NOT_CONFIGURED', 'ONBOARD_ENC_KEY not set', 500);

    const data = {
      name: dto.name,
      provider: dto.provider,
      region: dto.region,
      ip: dto.ip,
      sshPort: dto.sshPort ?? 22,
      sshPasswordEnc: dto.sshPassword ? aes256GcmEncrypt(dto.sshPassword, encKey) : null,
      sshPrivateKeyEnc: dto.sshPrivateKey ? aes256GcmEncrypt(dto.sshPrivateKey, encKey) : null,
      agentHmacSecret: aes256GcmEncrypt(agentHmac, encKey),
      sellPlan: dto.sellPlan ?? null,
      totalCpu: dto.cpu ?? DEFAULT_CAPACITY.totalCpu,
      totalRamMb: dto.ramMb ?? DEFAULT_CAPACITY.totalRamMb,
      totalStorageGb: dto.storageGb ?? DEFAULT_CAPACITY.totalStorageGb,
      reservedCpu: dto.reservedCpu ?? DEFAULT_CAPACITY.reservedCpu,
      reservedRamMb: dto.reservedRamMb ?? DEFAULT_CAPACITY.reservedRamMb,
      reservedStorageGb: dto.reservedStorageGb ?? DEFAULT_CAPACITY.reservedStorageGb,
      commandLog: Array.isArray(dto.commandLog) && dto.commandLog.length
        ? pushCommandLog(
            existing?.commandLog,
            ...(dto.commandLog as any[]).map((e) => ({
              at: e.at || new Date().toISOString(),
              stage: e.stage || 'probe',
              cmd: e.cmd,
              out: e.out ?? '',
              code: typeof e.code === 'number' ? e.code : 0,
            }))
          )
        : undefined,
      status: NodeStatus.PROVISIONING,
    };
    const node = existing
      ? await this.prisma.node.update({ where: { id: existing.id }, data })
      : await this.prisma.node.create({ data });
    await this.realtime.nodeStatus(node.id, NodeStatus.PROVISIONING);
    await this.queue.add(JOBS.NODE_ONBOARD, { nodeId: node.id }, {
      attempts: 3, backoff: { type: 'exponential', delay: 15_000 },
      removeOnComplete: { age: 24 * 3600 }, removeOnFail: { age: 7 * 24 * 3600 },
    });
    this.logger.log(`node ${dto.name} (${dto.ip}) queued`);
    return node;
  }

  async probe(dto: ProbeNodeDto) {
    const session = new SshSession();
    const transcript: ProbeStep[] = [];
    const record = async (cmd: string): Promise<string> => {
      await this.realtime.probeProgress({ nodeId: dto.ip, step: 'exec', cmd, timestamp: new Date().toISOString() });
      try {
        const r = await session.exec(cmd, 20_000);
        transcript.push({ cmd, out: r.out.trim(), code: r.code });
      await this.realtime.probeProgress({ nodeId: dto.ip, step: 'output', cmd, out: r.out.trim(), code: r.code, timestamp: new Date().toISOString() });
        return r.out.trim();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        transcript.push({ cmd, out: msg, code: -1 });
        throw err;
      }
    };
    try {
      await this.realtime.probeProgress({ nodeId: dto.ip, step: 'connecting', timestamp: new Date().toISOString() });
      await session.connect({
        host: dto.ip,
        port: dto.sshPort ?? 22,
        user: dto.sshUser ?? 'root',
        password: dto.sshPassword,
        privateKey: dto.sshPrivateKey,
        timeoutMs: dto.timeoutMs ?? 20_000,
      });
      await this.realtime.probeProgress({ nodeId: dto.ip, step: 'connected', timestamp: new Date().toISOString() });
      const cpu = Math.max(1, parseInt(await record('nproc'), 10) || 1);
      const memKb = parseInt(await record("grep '^MemTotal' /proc/meminfo | awk '{print $2}'"), 10) || 0;
      const ramMb = Math.max(512, Math.round(memKb / 1024));
      const storageGb = Math.max(1, Math.round((parseInt(await record("df -B1 / | tail -1 | awk '{print $2}'"), 10) || 0) / 1_000_000_000));
      const os = await record("(. /etc/os-release >/dev/null 2>&1 && echo \"$PRETTY_NAME\") || uname -o");
      const arch = await record('uname -m');

            // Detect Docker and enumerate live containers so the control plane can
      // reconcile their resource usage before selling capacity on this box.
      let dockerInstalled = false;
      let containers: ProbeResult['containers'] = [];
      try {
        const ver = await record('docker --version');
        dockerInstalled = ver.length > 0 && !ver.toLowerCase().includes('not found');
        await this.realtime.probeProgress({ nodeId: dto.ip, step: 'docker-detected', out: ver, timestamp: new Date().toISOString() });
      } catch {
        dockerInstalled = false;
      }
      if (dockerInstalled) {
        try {
          await this.realtime.probeProgress({ nodeId: dto.ip, step: 'docker-ps', timestamp: new Date().toISOString() });
          const raw = await record(DOCKER_PS);
          containers = raw
            .split('\n')
            .filter((l) => l.trim())
            .map((l: string) => {
              const [id, name, image, status] = l.split('\t');
              return { id: id ?? '', name: name ?? '', image: image ?? '', status: status ?? '' };
            });
          await this.realtime.probeProgress({ nodeId: dto.ip, step: 'docker-ps-done', out: `${containers.length} containers found`, timestamp: new Date().toISOString() });
        } catch {
          containers = [];
        }
      }
      const even = (n: number) => (cpu % n === 0 ? n : 0);
      const plans = [
        { label: 'Sell whole box', slices: [{ cpu, ramMb, storageGb }] },
        ...(even(2) ? [{ label: `Split into ${even(2)} equal halves`, slices: [{ cpu: cpu / 2, ramMb: Math.round(ramMb / 2), storageGb: Math.floor(storageGb / 2) }] }] : []),
        ...(even(4) ? [{ label: `Split into ${even(4)} equal quarters`, slices: [{ cpu: cpu / 4, ramMb: Math.round(ramMb / 4), storageGb: Math.floor(storageGb / 4) }] }] : []),
      ];
      const score = cpu + ramMb / 1024 / 2 + storageGb / 25;
      const useCase =
        score <= 2
          ? 'Single small / dev box'
          : score <= 4
            ? 'Two small boxes: best to split into halves'
            : 'Four small boxes: best to split into quarters';

      await this.realtime.probeProgress({ nodeId: dto.ip, step: 'complete', timestamp: new Date().toISOString() });
      return { ip: dto.ip, cpu, ramMb, storageGb, os, arch, dockerInstalled, containers, useCase, plans, transcript };
    } finally {
      session.end();
    }
  }
}
