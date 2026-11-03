import { Injectable, Logger, StreamableFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createReadStream, createWriteStream, existsSync, unlinkSync } from 'fs';
import { spawn } from 'child_process';
import { createHash } from 'crypto';
import { Transform } from 'stream';
import { pipeline } from 'stream/promises';
import {
  AppError,
  JOBS,
  QUEUES,
  aes256GcmDecrypt,
} from '@nairacloud/common';
import {
  BackupModel,
  BackupStatus,
  InstanceModel,
  InstanceStatus,
  NodeModel,
  PlanModel,
  Role,
} from '@nairacloud/mongoose';
import {
  backupAbsPath,
  backupFreeBytes,
  backupManifestPath,
  backupRelPath,
  backupRoot,
  ensureBackupDirs,
  fileSize,
  finalizeTemp,
  removeBackupFiles,
  writeManifest,
} from './backup-storage';

const IN_FLIGHT = new Set<string>([
  BackupStatus.PENDING,
  BackupStatus.RUNNING,
  BackupStatus.UPLOADING,
]);

type BackupRow = {
  _id?: string;
  id?: string;
  instanceId: string;
  userId?: string;
  organizationId?: string;
  nodeIdAtBackup?: string;
  hostname?: string;
  image?: string;
  status: string;
  trigger?: string;
  bytes?: number;
  sha256?: string;
  relPath?: string;
  absPathHint?: string;
  errorMessage?: string;
  createdAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
};

@Injectable()
export class BackupsService {
  private readonly logger = new Logger(BackupsService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectQueue(QUEUES.BACKUPS) private readonly queue: Queue,
  ) {}

  private root() {
    return backupRoot(this.config.get<string>('BACKUP_ROOT') || undefined);
  }

  private async requireInstance(userId: string, instanceId: string, role?: string) {
    const instance = (await InstanceModel.findOne({
      _id: instanceId,
      deletedAt: null,
    })) as any;
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    const admin = role === Role.ADMIN || role === Role.SUPPORT;
    if (!admin && instance.userId !== userId) {
      throw new AppError('FORBIDDEN', 'Not your instance', 403);
    }
    return instance;
  }

  async create(userId: string, instanceId: string, role?: string) {
    const instance = await this.requireInstance(userId, instanceId, role);
    if (
      ![InstanceStatus.RUNNING, InstanceStatus.STOPPED].includes(instance.status)
    ) {
      throw new AppError(
        'BAD_STATE',
        `Cannot backup while instance is ${instance.status}`,
        409,
      );
    }
    if (!instance.nodeId) {
      throw new AppError('NOT_PROVISIONED', 'Instance has no node', 409);
    }

    const inflight = (await BackupModel.findOne({
      instanceId,
      status: { $in: [...IN_FLIGHT] },
    }).lean()) as unknown as BackupRow | null;
    if (inflight) {
      throw new AppError(
        'BACKUP_IN_FLIGHT',
        'A backup is already running for this instance',
        409,
      );
    }

    const plan = instance.planId
      ? ((await PlanModel.findOne({ _id: instance.planId }).lean()) as unknown as {
          storageGb?: number;
        } | null)
      : null;
    const needGb = Number(plan?.storageGb ?? 20) + 2;
    const free = backupFreeBytes(this.root());
    if (free < needGb * 1024 * 1024 * 1024) {
      throw new AppError(
        'BACKUP_DISK_FULL',
        `Master host needs ~${needGb} GiB free for this backup`,
        507,
      );
    }

    const instanceIdKey = String(instance._id ?? instance.id);
    const doc = (await BackupModel.create({
      instanceId: instanceIdKey,
      userId: instance.userId,
      organizationId: instance.organizationId,
      nodeIdAtBackup: instance.nodeId,
      hostname: instance.hostname,
      image: instance.image,
      status: BackupStatus.PENDING,
      trigger: 'manual',
      updatedAt: new Date(),
    })) as any;
    const backupId = String(doc._id ?? doc.id);

    await this.queue.add(
      JOBS.BACKUP_INSTANCE,
      { backupId },
      { attempts: 2, backoff: { type: 'exponential', delay: 5000 } },
    );

    const lean =
      typeof doc.toObject === 'function' ? doc.toObject() : (doc as BackupRow);
    return this.toPublic({ ...lean, _id: backupId });
  }

  async list(userId: string, instanceId: string, role?: string) {
    await this.requireInstance(userId, instanceId, role);
    const rows = (await BackupModel.find({ instanceId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()) as unknown as BackupRow[];
    return rows.map((r) => this.toPublic(r));
  }

  async get(userId: string, instanceId: string, backupId: string, role?: string) {
    await this.requireInstance(userId, instanceId, role);
    const row = (await BackupModel.findOne({
      _id: backupId,
      instanceId,
    }).lean()) as unknown as BackupRow | null;
    if (!row) throw new AppError('NOT_FOUND', 'Backup not found', 404);
    return this.toPublic(row);
  }

  async download(
    userId: string,
    instanceId: string,
    backupId: string,
    role?: string,
  ): Promise<{ file: StreamableFile; filename: string }> {
    await this.requireInstance(userId, instanceId, role);
    const row = (await BackupModel.findOne({
      _id: backupId,
      instanceId,
    }).lean()) as unknown as BackupRow | null;
    if (!row) throw new AppError('NOT_FOUND', 'Backup not found', 404);
    if (row.status !== BackupStatus.READY || !row.relPath) {
      throw new AppError('BAD_STATE', 'Backup is not ready to download', 409);
    }
    const abs = backupAbsPath(instanceId, backupId, this.root());
    const stream = createReadStream(abs);
    const hostname = row.hostname || instanceId;
    const filename = `${hostname}-${backupId}.tar.gz`;
    return {
      file: new StreamableFile(stream, {
        type: 'application/gzip',
        disposition: `attachment; filename="${filename}"`,
      }),
      filename,
    };
  }

  async remove(userId: string, instanceId: string, backupId: string, role?: string) {
    await this.requireInstance(userId, instanceId, role);
    const row = (await BackupModel.findOne({
      _id: backupId,
      instanceId,
    })) as any;
    if (!row) throw new AppError('NOT_FOUND', 'Backup not found', 404);
    if (IN_FLIGHT.has(String(row.status))) {
      throw new AppError('BAD_STATE', 'Cannot delete a backup that is still running', 409);
    }
    removeBackupFiles(instanceId, backupId, this.root());
    await BackupModel.deleteOne({ _id: backupId });
    return { ok: true };
  }

  /**
   * Worker entry: export guest filesystem on the compute node over SSH
   * (`docker export | gzip`) straight onto the master disk, then catalog it.
   * shortcut: SSH pull instead of HTTP upload — nginx body limit cannot fit full guests.
   */
  async runBackupJob(backupId: string): Promise<void> {
    const backup = (await BackupModel.findOne({ _id: backupId })) as any;
    if (!backup) {
      this.logger.warn(`backup job missing catalog row ${backupId}`);
      return;
    }
    const instance = (await InstanceModel.findOne({
      _id: backup.instanceId,
    })) as any;
    const node = instance?.nodeId
      ? ((await NodeModel.findOne({ _id: instance.nodeId }).lean()) as unknown as any)
      : null;
    if (!instance || !node || !node.ip) {
      await BackupModel.updateOne(
        { _id: backupId },
        {
          $set: {
            status: BackupStatus.FAILED,
            errorMessage: 'Instance or node missing',
            updatedAt: new Date(),
            completedAt: new Date(),
          },
        },
      );
      return;
    }

    await BackupModel.updateOne(
      { _id: backupId },
      {
        $set: {
          status: BackupStatus.RUNNING,
          startedAt: new Date(),
          updatedAt: new Date(),
          nodeIdAtBackup: instance.nodeId,
        },
      },
    );

    const root = this.root();
    const instanceId = String(instance._id ?? instance.id);
    ensureBackupDirs(instanceId, root);
    const dest = backupAbsPath(instanceId, backupId, root);
    const temp = `${dest}.partial`;
    const container = `nc-${instanceId}`;

    try {
      await BackupModel.updateOne(
        { _id: backupId },
        { $set: { status: BackupStatus.UPLOADING, updatedAt: new Date() } },
      );

      const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
      if (!encKey || !node.sshPasswordEnc) {
        throw new Error('node ssh credentials missing');
      }
      const password = aes256GcmDecrypt(String(node.sshPasswordEnc), encKey);
      const ip = String(node.ip);

      const out = createWriteStream(temp, { mode: 0o600 });
      const hash = createHash('sha256');
      let bytes = 0;
      const hasher = new Transform({
        transform(chunk, _enc, cb) {
          bytes += chunk.length;
          hash.update(chunk);
          cb(null, chunk);
        },
      });
      const child = spawn(
        '/usr/bin/sshpass',
        [
          '-e',
          'ssh',
          '-o',
          'StrictHostKeyChecking=no',
          '-o',
          'ConnectTimeout=20',
          `root@${ip}`,
          `bash -o pipefail -c 'docker export ${container} | gzip -c'`,
        ],
        {
          env: { ...process.env, SSHPASS: password },
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      let stderr = '';
      child.stderr?.on('data', (c: Buffer) => {
        if (stderr.length < 2000) stderr += c.toString('utf8');
      });
      const exitCode = new Promise<number>((resolve, reject) => {
        child.on('error', reject);
        child.on('close', (code) => resolve(code ?? 1));
      });
      try {
        await pipeline(child.stdout!, hasher, out);
      } catch (pipeErr) {
        child.kill('SIGTERM');
        throw pipeErr;
      }
      const code = await exitCode;
      if (code !== 0) {
        throw new Error((stderr || `ssh/docker export exit ${code}`).slice(0, 500));
      }
      if (bytes === 0) {
        throw new Error('backup archive was empty');
      }

      const sha256 = hash.digest('hex');
      await finalizeTemp(temp, dest);

      const relPath = backupRelPath(instanceId, backupId);
      const manifest = {
        backupId,
        instanceId,
        userId: instance.userId,
        hostname: instance.hostname,
        image: instance.image,
        nodeIdAtBackup: instance.nodeId,
        sha256,
        bytes: fileSize(dest),
        relPath,
        createdAt: new Date().toISOString(),
        trigger: 'manual',
      };
      writeManifest(backupManifestPath(instanceId, backupId, root), manifest);

      await BackupModel.updateOne(
        { _id: backupId },
        {
          $set: {
            status: BackupStatus.READY,
            sha256,
            bytes: manifest.bytes,
            relPath,
            absPathHint: dest,
            errorMessage: null,
            completedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );
      this.logger.log(
        `backup ready ${backupId} instance=${instanceId} bytes=${manifest.bytes} sha256=${sha256.slice(0, 12)}`,
      );
    } catch (err) {
      try {
        removeBackupFiles(instanceId, backupId, root);
      } catch {
        /* ignore */
      }
      try {
        if (existsSync(temp)) unlinkSync(temp);
      } catch {
        /* ignore */
      }
      const message = err instanceof Error ? err.message : String(err);
      await BackupModel.updateOne(
        { _id: backupId },
        {
          $set: {
            status: BackupStatus.FAILED,
            errorMessage: message.slice(0, 1000),
            completedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );
      this.logger.error(`backup failed ${backupId}: ${message}`);
      throw err;
    }
  }

  private toPublic(row: BackupRow) {
    const id = String(row._id ?? row.id);
    return {
      id,
      instanceId: row.instanceId,
      hostname: row.hostname ?? null,
      image: row.image ?? null,
      status: row.status,
      trigger: row.trigger ?? null,
      bytes: row.bytes ?? null,
      sha256: row.sha256 ?? null,
      nodeIdAtBackup: row.nodeIdAtBackup ?? null,
      errorMessage: row.errorMessage ?? null,
      createdAt: row.createdAt ?? null,
      startedAt: row.startedAt ?? null,
      completedAt: row.completedAt ?? null,
      downloadName:
        row.status === BackupStatus.READY
          ? `${row.hostname || row.instanceId}-${id}.tar.gz`
          : null,
    };
  }
}
