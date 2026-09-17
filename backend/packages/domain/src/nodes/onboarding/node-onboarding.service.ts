import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { AppError, JOBS, QUEUES, aes256GcmEncrypt, randomToken } from '@nairacloud/common';
import { NodeStatus, PrismaService } from '@nairacloud/prisma';
import { RealtimePublisher } from '../../realtime/realtime.publisher';
import { AlertsService } from '../../alerts/alerts.service';
import { OnboardNodeDto } from './onboard-node.dto';
import { ProbeNodeDto } from './probe-node.dto';
import { SshSession } from './ssh-executor';

const DEFAULT_CAPACITY = {
  totalCpu: 8,
  totalRamMb: 32_768,
  totalStorageGb: 500,
  reservedCpu: 1,
  reservedRamMb: 4_096,
  reservedStorageGb: 50,
} as const;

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
    const exec = async (cmd: string): Promise<string> => {
      const r = await session.exec(cmd, 20_000);
      return (r as { out: string }).out.trim();
    };
    try {
      await session.connect({
        host: dto.ip,
        port: dto.sshPort ?? 22,
        user: dto.sshUser ?? 'root',
        password: dto.sshPassword,
        privateKey: dto.sshPrivateKey,
        timeoutMs: dto.timeoutMs ?? 20_000,
      });
      const cpu = Math.max(1, parseInt(await exec('nproc'), 10) || 1);
      const memKb = parseInt(await exec("grep '^MemTotal' /proc/meminfo | awk '{print $2}'"), 10) || 0;
      const ramMb = Math.max(512, Math.round(memKb / 1024));
      const storageGb = Math.max(1, Math.round((parseInt(await exec("df -B1 / | tail -1 | awk '{print $2}'"), 10) || 0) / 1_000_000_000));
      const os = await exec("(. /etc/os-release >/dev/null 2>&1 && echo \"$PRETTY_NAME\") || uname -o");
      const arch = await exec('uname -m');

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

      return { ip: dto.ip, cpu, ramMb, storageGb, os, arch, useCase, plans };
    } finally {
      session.end();
    }
  }
}
