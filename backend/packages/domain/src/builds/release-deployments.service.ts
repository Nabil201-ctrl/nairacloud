import { acquireWorkspaceSlot, workspaceAdmissionKey, workspaceBuildConcurrency, WORKSPACE_ADMISSION_COLLECTION, type WorkspaceOwner, type WorkspaceSlot } from './workspace-admission';
import { guestArtifactCommitCommand, guestArtifactRestoreCommand, parseGuestArtifactCommit } from './release-performance';
import type { SshSession } from '../nodes/onboarding/ssh-executor';
import { ConflictException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { GridFSBucket, ObjectId, type Document } from 'mongodb';
import { type ClusterObjectStore, ObjectStoreError } from '../cluster-object-store';
import { clusterStorageForInstance } from '../guest-cluster-storage';
import { createHash } from 'node:crypto';
import type { Queue } from 'bullmq';
import type Redis from 'ioredis';
import { InstanceModel, PartnerProgramModel } from '@nairacloud/mongoose';
import { JOBS, QUEUES } from '@nairacloud/common';
import { MongooseService } from '@nairacloud/mongoose';
import { ConfigService } from '@nestjs/config';
import { aes256GcmDecrypt, aes256GcmEncrypt } from '@nairacloud/common';
import { injectRedis } from '../redis/redis.module';
import { platformRouteHostname, validateRouteLabel } from '../instances/site-routes';
import { accountReleaseOwner, isAccountRelease, releaseInstanceScope } from './release-instance-scope';

const MAX_ARTIFACT_BYTES = 25 * 1024 * 1024;
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

/** Realtime build lines live only in Redis (TTL) — never in MongoDB. */
const LIVE_LOG_TTL_SECONDS = 60 * 60;
const MAX_LIVE_LOG_LINES = 2_000;

export type ReleaseLiveLogStep = 'clone' | 'install' | 'build' | 'deploy' | 'runtime';
export type ReleaseLiveLogLine = {
  n: number;
  at: string;
  step: ReleaseLiveLogStep;
  stream: 'stdout' | 'stderr';
  text: string;
};

export interface SubmitReleaseInput {
  deploymentId: string;
  instanceId: string;
  projectId: string;
  projectName?: string;
  /** Stable edge-route label for this project on a shared instance. */
  routeLabel?: string;
  artifactBase64: string;
  sha256: string;
  installCommand?: string;
  buildCommand?: string;
  outputDirectory?: string;
  rootDirectory?: string;
  stripTopLevel?: boolean;
  env?: Record<string, string>;
  startCommand: string;
  port: number;
  healthPath?: string;
  customDomains?: string[] | null;
}

@Injectable()
export class ReleaseDeploymentsService implements OnModuleInit {
  private readonly bucketName = 'deplogramReleaseArtifacts';

  constructor(
    private readonly mongoose: MongooseService,
    @InjectQueue(QUEUES.BUILDS) private readonly builds: Queue,
    private readonly config: ConfigService,
    @injectRedis() private readonly redis: Redis,
  ) {}

  acquireWorkspaceAdmission(instance: WorkspaceOwner, partnerId: string, warn: (message: string) => void) {
    return acquireWorkspaceSlot(
      this.db().collection<WorkspaceSlot>(WORKSPACE_ADMISSION_COLLECTION),
      workspaceAdmissionKey(instance, partnerId),
      workspaceBuildConcurrency(this.config.get<string>('BUILD_WORKSPACE_CONCURRENCY')),
      warn,
    );
  }

  async onModuleInit(): Promise<void> {
    workspaceBuildConcurrency(this.config.get<string>('BUILD_WORKSPACE_CONCURRENCY'));
    const db = this.mongoose.connection.db;
    if (!db) throw new Error('MongoDB is not connected');
    await db.collection(WORKSPACE_ADMISSION_COLLECTION).createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: 'workspace_release_admission_expiry' },
    );
    await db.collection('deplogramReleases').createIndex(
      { partnerId: 1, deploymentId: 1 },
      { unique: true, name: 'deplogram_release_partner_deployment_unique' },
    );
    await db.collection('deplogramReleases').createIndex(
      { partnerId: 1, instanceId: 1, createdAt: -1 },
      { name: 'deplogram_release_instance_history' },
    );
    await db.collection('deplogramReleases').createIndex(
      { instanceId: 1, artifactFileId: 1 },
      { name: 'deplogram_release_instance_artifacts' },
    );
  }

  private db() {
    const db = this.mongoose.connection.db;
    if (!db) throw new Error('MongoDB is not connected');
    return db;
  }

  private bucket(): GridFSBucket {
    return new GridFSBucket(this.db(), { bucketName: this.bucketName });
  }


  /** Enqueue idempotently so an HTTP retry can recover a PENDING release if
   * Redis was unavailable after its MongoDB record was created. */
  private async enqueueRelease(releaseId: string, partnerId: string): Promise<void> {
    const jobId = `deplogram-release-${releaseId}`;
    const existingJob = await this.builds.getJob(jobId);
    if (existingJob) {
      const state = await existingJob.getState();
      if (['waiting', 'active', 'delayed', 'waiting-children', 'prioritized'].includes(state)) return;
      await existingJob.remove();
    }
    await this.builds.add(
      JOBS.DEPLOY_RELEASE,
      { releaseId, partnerId },
      {
        jobId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }

  async submit(partnerId: string, input: SubmitReleaseInput) {
    this.validate(input);
    const partner = await PartnerProgramModel.findOne({ _id: partnerId, isActive: true }).lean();
    if (!partner) throw new NotFoundException('Partner program not found');
    return this.submitRelease(partnerId, input);
  }

  async submitForAccount(userId: string, input: SubmitReleaseInput) {
    this.validate(input);
    return this.submitRelease(accountReleaseOwner(userId), input);
  }

  private async submitRelease(partnerId: string, input: SubmitReleaseInput) {
    const scope = releaseInstanceScope(partnerId);

    const instance = await InstanceModel.findOne({
      _id: input.instanceId,
      ...scope,
      deletedAt: null,
      status: 'RUNNING',
    }).lean() as any;
    if (!instance) throw new NotFoundException('A running instance belonging to this partner was not found');

    const buffer = Buffer.from(input.artifactBase64, 'base64');
    if (!buffer.length || buffer.length > MAX_ARTIFACT_BYTES) {
      throw new ConflictException('Artifact must be between 1 byte and 25 MiB');
    }
    const actualSha = createHash('sha256').update(buffer).digest('hex');
    if (actualSha !== input.sha256.toLowerCase()) {
      throw new ConflictException('Artifact SHA-256 does not match the uploaded bytes');
    }

    const releases = this.db().collection('deplogramReleases');
    // A free-tier workspace shares ONE compute instance between up to three
    // projects. Never let a single project claim exclusive ownership of the
    // instance: each project instead receives its own edge route (derived from
    // the project name) on the shared instance.
    const hasReleases = Boolean(await releases.findOne(
      {
        instanceId: input.instanceId,
        status: { $in: ['PENDING', 'RUNNING', 'ACTIVE', 'SUPERSEDED', 'RECOVERY_REQUIRED'] },
      },
      { projection: { _id: 1 } },
    ));

    // Only the first project on a fresh instance renames the instance hostname.
    // Renaming it later would invalidate every public URL already handed out.
    const sanitizedProjectName = input.projectName ? this.sanitizeHostname(input.projectName) : null;
    const canRenameInstance = !isAccountRelease(partnerId) && !hasReleases && Boolean(sanitizedProjectName);
    const hostnameUpdate =
      canRenameInstance && instance.hostname !== sanitizedProjectName
        ? { hostname: sanitizedProjectName }
        : {};
    // The project that names the instance also owns the bare-hostname `web`
    // route, so `{hostname}.nairacloud.xyz` serves the app instead of staying
    // on the untouched default port 80. Later projects on a shared instance get
    // their own unique route label.
    const namesInstance = !hasReleases && Boolean(sanitizedProjectName) &&
      (canRenameInstance || instance.hostname === sanitizedProjectName);
    const routeLabel = await this.uniqueRouteLabel(
      input.instanceId,
      input.projectId,
      input,
      namesInstance,
    );

    const assignedInstance = await InstanceModel.findOneAndUpdate(
      {
        _id: input.instanceId,
        ...scope,
        deletedAt: null,
        status: 'RUNNING',
      },
      {
        $set: {
          ...hostnameUpdate,
          // Retained for older control-plane builds; no longer exclusive.
          ...(!isAccountRelease(partnerId) && !instance.deplogramProjectId ? { deplogramProjectId: input.projectId } : {}),
          updatedAt: new Date(),
        },
      },
      { new: true },
    ).lean();
    if (!assignedInstance) {
      throw new ConflictException('This NairaCloud instance is no longer running. Redeploy to provision it again.');
    }

    const existing = await releases.findOne({ partnerId, deploymentId: input.deploymentId });
    if (existing) {
      if (existing.instanceId !== input.instanceId || existing.projectId !== input.projectId) {
        throw new ConflictException('A deployment ID cannot be moved to a different project or instance');
      }
      if (existing.sourceArtifactSha256 !== actualSha) {
        throw new ConflictException('A deployment ID is immutable and already has a different artifact');
      }
      const existingUrl = this.releaseUrl(assignedInstance, existing.routeLabel ?? routeLabel);
      if (['ACTIVE', 'SUPERSEDED', 'RECOVERY_REQUIRED'].includes(existing.status)) {
        return this.publicRelease(existing, existingUrl);
      }
      if (!['PENDING', 'RUNNING', 'FAILED'].includes(existing.status)) {
        return this.publicRelease(existing, existingUrl);
      }
      if (existing.status === 'FAILED') {
        await releases.updateOne(
          { _id: existing._id, partnerId, status: 'FAILED' },
          { $set: { status: 'PENDING', error: null, updatedAt: new Date() } },
        );
      }
      await this.enqueueRelease(String(existing._id), partnerId);
      return this.publicRelease({
        ...existing,
        status: existing.status === 'RUNNING' ? 'RUNNING' : 'PENDING',
      }, existingUrl);
    }

    // A new submission supersedes any older PENDING release of the SAME
    // project, even when the instance's pending pointer no longer references it
    // (for example a release queued before the pointer was set). Two rapid
    // deploys of one project must not both run, while a queued deployment of
    // another project on the shared instance keeps running independently.
    const olderPending = await releases.find(
      {
        instanceId: input.instanceId,
        projectId: input.projectId,
        status: 'PENDING',
        deploymentId: { $ne: input.deploymentId },
      },
      { projection: { _id: 1 } },
    ).toArray();
    for (const pending of olderPending) {
      const pendingId = String(pending._id);
      const pendingJob = await this.builds.getJob(`deplogram-release-${pendingId}`);
      let pendingState = 'missing';
      if (pendingJob) {
        try { pendingState = await pendingJob.getState(); } catch { pendingState = 'missing'; }
      }
      // Never supersede a job that is already running; it may still activate.
      if (pendingState === 'active') continue;
      await releases.updateOne(
        { _id: pending._id, partnerId, status: 'PENDING' },
        {
          $set: {
            status: 'SUPERSEDED',
            error: 'Superseded by a newer deployment',
            updatedAt: new Date(),
          },
        },
      );
      if (pendingJob) await pendingJob.remove().catch(() => undefined);
    }

    // Clear a stale instance lock that belongs to this project and is not held
    // by a live job, so a crashed release cannot block future deployments.
    const stalePendingId = (assignedInstance as any)?.deplogramPendingReleaseId
      ? String((assignedInstance as any).deplogramPendingReleaseId)
      : null;
    if (stalePendingId) {
      const staleJob = await this.builds.getJob(`deplogram-release-${stalePendingId}`);
      const staleState = staleJob ? await staleJob.getState() : 'missing';
      if (staleState !== 'active') {
        const stale = await releases.findOne({ _id: this.objectId(stalePendingId), partnerId });
        const supersedable = ['PENDING', 'RETRYING', 'FAILED', 'SUPERSEDED'];
        if (stale && stale.projectId === input.projectId && supersedable.includes(stale.status)) {
          const updated = await releases.updateOne(
            { _id: stale._id, partnerId, status: { $in: supersedable } },
            {
              $set: {
                status: 'SUPERSEDED',
                error: 'Superseded by a newer deployment',
                updatedAt: new Date(),
              },
            },
          );
          if (updated.matchedCount && staleJob) await staleJob.remove().catch(() => undefined);
          if (updated.matchedCount) await InstanceModel.updateOne(
            { _id: input.instanceId, ...scope, deplogramPendingReleaseId: stalePendingId },
            { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
          );
        }
      }
    }

    const sourceArtifactFileId = await this.storeSourceArtifact(
      partnerId,
      input.deploymentId,
      input.instanceId,
      buffer,
      actualSha,
    );

    const doc = {
      partnerId,
      deploymentId: input.deploymentId,
      instanceId: input.instanceId,
      projectId: input.projectId,
      routeLabel,
      sourceArtifactFileId,
      sourceArtifactSha256: actualSha,
      artifactFileId: null,
      artifactSha256: null,
      artifactBytes: null,
      installCommand: input.installCommand?.trim() || null,
      buildCommand: input.buildCommand?.trim() || null,
      outputDirectory: input.outputDirectory?.trim() || null,
      rootDirectory: input.rootDirectory?.trim() || '',
      stripTopLevel: input.stripTopLevel === true,
      envEnc: aes256GcmEncrypt(JSON.stringify(input.env ?? {}), this.config.getOrThrow<string>('ONBOARD_ENC_KEY')),
      startCommand: input.startCommand.trim(),
      port: input.port,
      healthPath: input.healthPath ?? '/',
      customDomains: input.customDomains ?? null,
      status: 'PENDING',
      events: [],
      previousRoutes: null,
      previousReleaseId: null,
      previousReleasePort: null,
      candidatePort: null,
      error: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const result = await releases.insertOne(doc);
    await this.enqueueRelease(String(result.insertedId), partnerId);
    return this.publicRelease({ ...doc, _id: result.insertedId }, this.releaseUrl(assignedInstance, routeLabel));
  }

  /**
   * Pick a stable, DNS-safe route label for a project and keep it unique among
   * the projects sharing this instance. Colliding names get a deterministic
   * suffix derived from the project id so a later deploy keeps the same URL.
   */
  private async uniqueRouteLabel(
    instanceId: string,
    projectId: string,
    input: SubmitReleaseInput,
    firstProjectOwnsWeb = false,
  ): Promise<string> {
    const releases = this.db().collection('deplogramReleases');

    // A project keeps the route label it already published on this instance so
    // later deploys keep the same public URL.
    const existingForProject = await releases.findOne(
      {
        instanceId,
        projectId,
        routeLabel: { $nin: [null, ''] },
        status: { $in: ['PENDING', 'RUNNING', 'ACTIVE', 'SUPERSEDED', 'RECOVERY_REQUIRED'] },
      },
      { sort: { createdAt: -1 }, projection: { routeLabel: 1 } },
    );
    const existingLabel = String(existingForProject?.routeLabel ?? '').trim().toLowerCase();
    if (existingLabel) return existingLabel;

    // The first project on a fresh instance owns the bare-hostname route.
    if (firstProjectOwnsWeb) return 'web';

    const raw = String(input.routeLabel || input.projectName || '').trim().toLowerCase();
    let base = raw
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    // `web` is the instance's bare-hostname route, not a per-project label.
    if (!base || base === 'web' || validateRouteLabel(base)) base = 'app';

    const used = await releases
      .find(
        {
          instanceId,
          projectId: { $ne: projectId },
          status: { $in: ['PENDING', 'RUNNING', 'ACTIVE', 'SUPERSEDED', 'RECOVERY_REQUIRED'] },
        },
        { projection: { routeLabel: 1 } },
      )
      .toArray();
    const taken = new Set(
      used.map((release: any) => String(release.routeLabel ?? '').trim().toLowerCase()).filter(Boolean),
    );
    if (!taken.has(base)) return base;

    return this.hashRouteLabel(base, projectId, taken);
  }

  /** Deterministic collision-free label: `name-<project hash>`. */
  private hashRouteLabel(base: string, projectId: string, taken: Set<string>): string {
    const suffix = createHash('sha256').update(projectId).digest('hex').slice(0, 6);
    let candidate = `${base.slice(0, 25)}-${suffix}`;
    if (taken.has(candidate)) {
      candidate = `app-${createHash('sha256').update(projectId).digest('hex').slice(0, 12)}`;
    }
    return candidate.slice(0, 32);
  }

  /**
   * Guarantee that a release's route label is not already used by another
   * project's live/pending release on the same instance. Two submissions can
   * compute the same label concurrently before either record exists; this
   * check runs at activation time (after both records are visible) and moves
   * the label to a deterministic project-suffixed value when needed.
   */
  async ensureExclusiveRouteLabel(release: any, partnerId: string, reservedLabels: readonly string[] = []): Promise<string> {
    const releases = this.db().collection('deplogramReleases');
    const instanceId = String(release.instanceId);
    const projectId = String(release.projectId);
    const original = String(release.routeLabel ?? '').trim().toLowerCase() || 'web';
    let label = original;

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const clash = await releases.findOne({
        instanceId,
        projectId: { $ne: projectId },
        routeLabel: label,
        status: { $in: ['PENDING', 'RUNNING', 'ACTIVE', 'RECOVERY_REQUIRED'] },
      });
      if (!clash && !reservedLabels.includes(label)) {
        if (label !== original) {
          await releases.updateOne(
            { _id: release._id, partnerId },
            { $set: { routeLabel: label, updatedAt: new Date() } },
          );
          release.routeLabel = label;
        }
        return label;
      }

      const used = await releases
        .find(
          { instanceId, projectId: { $ne: projectId }, routeLabel: { $nin: [null, ''] } },
          { projection: { routeLabel: 1 } },
        )
        .toArray();
      const taken = new Set(
        [...reservedLabels, ...used.map((r: any) => String(r.routeLabel).trim().toLowerCase()).filter(Boolean)],
      );
      taken.add(label);
      label = this.hashRouteLabel(label, projectId, taken);
    }

    await releases.updateOne(
      { _id: release._id, partnerId },
      { $set: { routeLabel: label, updatedAt: new Date() } },
    );
    release.routeLabel = label;
    return label;
  }

  /**
   * Platform (Deplogram) submissions authenticate as the platform service and
   * identify a workspace, not a partner program. Resolve the workspace-owned
   * instance and the platform partner, then reuse the standard release path.
   */
  async submitForWorkspace(workspaceId: string, input: SubmitReleaseInput) {
    const partnerId = await this.partnerIdForWorkspaceInstance(workspaceId, input.instanceId);
    return this.submit(partnerId, input);
  }

  /**
   * Release a workspace-owned instance from its Deplogram project binding so a
   * different project in the same workspace can deploy to it. Any release that
   * is still running is left untouched and will be superseded by the next
   * deploy, so a project deletion or teardown does not take the app down
   * abruptly.
   */
  async releaseInstanceForWorkspace(workspaceId: string, instanceId: string) {
    const instance = await InstanceModel.findOne({
      _id: instanceId,
      deletedAt: null,
      $or: [{ workspaceId }, { userId: workspaceId }],
    }).select({ _id: 1, deplogramProjectId: 1 }).lean() as any;
    if (!instance) throw new NotFoundException('Instance not found');
    await InstanceModel.updateOne(
      { _id: instance._id },
      { $set: { deplogramProjectId: null, updatedAt: new Date() } },
    );
    return {
      released: true,
      id: String(instance._id),
      previousProjectId: instance.deplogramProjectId ?? null,
    };
  }

  async getForWorkspace(workspaceId: string, releaseId: string, options?: { includeLogs?: boolean }) {
    const { release, instance } = await this.findWorkspaceRelease(workspaceId, releaseId);
    const url = this.releaseUrl(
      String(instance.partnerId) === String(release.partnerId) ? instance : null,
      release.routeLabel,
    );
    return this.releaseSnapshot(release, url, options?.includeLogs !== false);
  }

  async storedArtifactBytesForWorkspace(workspaceId: string): Promise<number> {
    // Released instances can still have retained build artifacts.
    const instances = await InstanceModel.find({
      $or: [{ workspaceId }, { userId: workspaceId }],
    }).select({ _id: 1 }).lean();
    if (instances.length === 0) return 0;

    const [usage] = await this.db().collection('deplogramReleases').aggregate<{ bytes: number }>([
      { $match: { instanceId: { $in: instances.map((instance) => String(instance._id)) }, artifactFileId: { $type: 'string' } } },
      // Rollbacks can share the same GridFS file. Count each stored file once.
      { $group: { _id: '$artifactFileId', size: { $max: '$artifactBytes' } } },
      { $set: { legacyId: { $convert: { input: '$_id', to: 'objectId', onError: null } } } },
      { $lookup: { from: `${this.bucketName}.files`, localField: 'legacyId', foreignField: '_id', as: 'file' } },
      { $group: { _id: null, bytes: { $sum: {
        $cond: [
          { $eq: ['$legacyId', null] },
          '$size',
          { $ifNull: [{ $arrayElemAt: ['$file.length', 0] }, 0] },
        ],
      } } } },
    ]).toArray();
    return usage?.bytes ?? 0;
  }

  // ── Realtime release logs (ephemeral, Redis only) ───────────────────────────

  private liveLogKey(releaseId: string): string {
    return `deplogram:release:logs:${releaseId}`;
  }

  private liveLogSeqKey(releaseId: string): string {
    return `${this.liveLogKey(releaseId)}:seq`;
  }

  /**
   * Append one line of live build/runtime output. This deliberately does not
   * touch MongoDB: the log is a realtime stream with a short TTL, so finished
   * builds do not accumulate log rows in the durable database.
   */
  async appendLiveLog(
    releaseId: string,
    _partnerId: string,
    input: { step: ReleaseLiveLogStep; stream: 'stdout' | 'stderr'; text: string },
  ): Promise<void> {
    try {
      const key = this.liveLogKey(releaseId);
      const seqKey = this.liveLogSeqKey(releaseId);
      const seq = await this.redis.incr(seqKey);
      // A degraded/no-op Redis client returns null; logs are best-effort.
      if (!seq) return;
      const line: ReleaseLiveLogLine = {
        n: seq,
        at: new Date().toISOString(),
        step: input.step,
        stream: input.stream,
        text: input.text.slice(0, 8_000),
      };
      const pipe = this.redis.pipeline();
      pipe.rpush(key, JSON.stringify(line));
      pipe.ltrim(key, -MAX_LIVE_LOG_LINES, -1);
      pipe.expire(key, LIVE_LOG_TTL_SECONDS);
      pipe.expire(seqKey, LIVE_LOG_TTL_SECONDS);
      await pipe.exec();
    } catch {
      // Realtime logs must never fail a deployment.
    }
  }

  async readLiveLogs(releaseId: string, after = 0, limit = MAX_LIVE_LOG_LINES): Promise<ReleaseLiveLogLine[]> {
    try {
      const raw = (await this.redis.lrange(this.liveLogKey(releaseId), 0, -1)) ?? [];
      const lines: ReleaseLiveLogLine[] = [];
      for (const entry of raw) {
        try {
          const line = JSON.parse(entry) as ReleaseLiveLogLine;
          if (line && typeof line.n === 'number' && line.n > after) lines.push(line);
        } catch {
          // Skip a torn/oversized entry rather than hiding the whole stream.
        }
      }
      return lines.sort((a, b) => a.n - b.n).slice(0, limit);
    } catch {
      return [];
    }
  }

  /**
   * A finished build keeps its output readable for the full TTL, then the
   * key expires. This is still ephemeral: nothing is written to MongoDB.
   */
  async closeLiveLog(releaseId: string): Promise<void> {
    try {
      await this.redis.expire(this.liveLogKey(releaseId), LIVE_LOG_TTL_SECONDS);
      await this.redis.expire(this.liveLogSeqKey(releaseId), LIVE_LOG_TTL_SECONDS);
    } catch {
      // ignore
    }
  }

  /** Keep a live tail's output available while the app keeps running. */
  async touchLiveLog(releaseId: string): Promise<void> {
    try {
      await this.redis.expire(this.liveLogKey(releaseId), LIVE_LOG_TTL_SECONDS);
      await this.redis.expire(this.liveLogSeqKey(releaseId), LIVE_LOG_TTL_SECONDS);
    } catch {
      // ignore
    }
  }

  /**
   * Active releases whose runtime output may still be worth tailing. Used by
   * the worker to re-attach app-log streams after a worker restart.
   */
  async listActiveReleasesForLogs(limit = 50): Promise<Array<{
    _id: unknown;
    partnerId: string;
    instanceId: string;
    envEnc?: string;
  }>> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const releases = await this.db()
      .collection('deplogramReleases')
      .find({ status: 'ACTIVE', updatedAt: { $gte: since } })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .project({ partnerId: 1, instanceId: 1, envEnc: 1 })
      .toArray();
    return releases.map((release) => ({
      _id: release._id,
      partnerId: String(release.partnerId),
      instanceId: String(release.instanceId),
      envEnc: release.envEnc ? String(release.envEnc) : undefined,
    }));
  }

  async rollbackForWorkspace(workspaceId: string, releaseId: string, deploymentId: string) {
    const { release } = await this.findWorkspaceRelease(workspaceId, releaseId);
    return this.rollback(String(release.partnerId), releaseId, deploymentId);
  }

  async getForAccount(userId: string, deploymentId: string, includeLogs = false) {
    const partnerId = accountReleaseOwner(userId);
    const release = await this.db().collection('deplogramReleases').findOne({ partnerId, deploymentId });
    if (!release) return null;
    const instance = await InstanceModel.findOne({
      _id: release.instanceId, ...releaseInstanceScope(partnerId), deletedAt: null,
    }).select({ hostname: 1 }).lean();
    const snapshot = instance ? release : { ...release, status: 'SUPERSEDED' };
    return this.releaseSnapshot(snapshot, this.releaseUrl(instance, release.routeLabel), includeLogs);
  }

  async rollbackForAccount(userId: string, releaseId: string, deploymentId: string) {
    return this.rollback(accountReleaseOwner(userId), releaseId, deploymentId);
  }

  private async findWorkspaceRelease(workspaceId: string, releaseId: string) {
    const release = await this.db().collection('deplogramReleases').findOne({
      _id: this.objectId(releaseId),
    });
    if (!release || isAccountRelease(String(release.partnerId))) throw new NotFoundException('Release not found');
    const instance = await InstanceModel.findOne({
      _id: release.instanceId,
      deletedAt: null,
      $or: [{ workspaceId }, { userId: workspaceId }],
    }).select({ hostname: 1, partnerId: 1 }).lean<{ hostname?: string; partnerId?: string }>();
    if (!instance) throw new NotFoundException('Release not found');
    return { release, instance };
  }

  private async partnerIdForWorkspaceInstance(workspaceId: string, instanceId: string): Promise<string> {
    const instance = await InstanceModel.findOne({
      _id: instanceId,
      deletedAt: null,
      status: 'RUNNING',
      $or: [{ workspaceId }, { userId: workspaceId }],
    }).select({ partnerId: 1 }).lean() as any;
    if (!instance) {
      throw new NotFoundException('A running instance for this workspace was not found');
    }
    if (instance.partnerId) {
      const existing = await PartnerProgramModel.findOne({ _id: instance.partnerId, isActive: true }).lean();
      if (existing) return String(instance.partnerId);
    }
    const partnerId = await this.resolvePlatformPartnerId();
    // Existing Deplogram instances were created before partner attribution was
    // recorded; attach them to the wholesale platform partner on first release.
    await InstanceModel.updateOne({ _id: instance._id }, { $set: { partnerId } });
    return partnerId;
  }

  private async resolvePlatformPartnerId(): Promise<string> {
    const configured = this.config.get<string>('DEPLOGRAM_PARTNER_PROGRAM_ID')?.trim();
    if (configured) {
      const partner = await PartnerProgramModel.findOne({ _id: configured, isActive: true }).lean();
      if (partner) return configured;
    }
    throw new NotFoundException('The configured platform partner program is unavailable.');
  }

  async rollback(partnerId: string, releaseId: string, deploymentId: string) {
    if (!RELEASE_ID_RE.test(deploymentId)) throw new ConflictException('Invalid deployment ID');
    const source = await this.db().collection('deplogramReleases').findOne({
      _id: this.objectId(releaseId),
      partnerId,
      status: { $in: ['ACTIVE', 'SUPERSEDED'] },
    });
    if (!source || !source.artifactFileId || !source.artifactSha256) {
      throw new NotFoundException('A previously activated immutable release artifact was not found');
    }
    const existing = await this.db().collection('deplogramReleases').findOne({ partnerId, deploymentId });
    if (existing) {
      if (existing.instanceId !== source.instanceId || existing.projectId !== source.projectId) {
        throw new ConflictException('A rollback deployment ID cannot be moved to a different project or instance');
      }
      if (existing.artifactSha256 !== source.artifactSha256) {
        throw new ConflictException('Deployment ID already belongs to a different immutable artifact');
      }
      const existingUrl = this.releaseUrl(
        { hostname: await this.instanceHostname(source.instanceId, partnerId) },
        existing.routeLabel ?? source.routeLabel,
      );
      if (['ACTIVE', 'SUPERSEDED', 'RECOVERY_REQUIRED'].includes(existing.status)) {
        return this.publicRelease(existing, existingUrl);
      }
      if (!['PENDING', 'RUNNING', 'FAILED'].includes(existing.status)) {
        return this.publicRelease(existing, existingUrl);
      }
      if (existing.status === 'FAILED') {
        await this.db().collection('deplogramReleases').updateOne(
          { _id: existing._id, partnerId, status: 'FAILED' },
          { $set: { status: 'PENDING', error: null, updatedAt: new Date() } },
        );
      }
      await this.enqueueRelease(String(existing._id), partnerId);
      return this.publicRelease({
        ...existing,
        status: existing.status === 'RUNNING' ? 'RUNNING' : 'PENDING',
      }, existingUrl);
    }
    const doc = {
      partnerId,
      deploymentId,
      instanceId: source.instanceId,
      projectId: source.projectId,
      routeLabel: source.routeLabel ?? null,
      sourceArtifactFileId: null,
      sourceArtifactSha256: null,
      artifactFileId: source.artifactFileId,
      artifactSha256: source.artifactSha256,
      artifactBytes: source.artifactBytes,
      installCommand: source.installCommand ?? null,
      buildCommand: null,
      outputDirectory: source.outputDirectory ?? null,
      rootDirectory: source.rootDirectory ?? '',
      stripTopLevel: false,
      envEnc: source.envEnc,
      startCommand: source.startCommand,
      port: source.port,
      healthPath: source.healthPath,
      status: 'PENDING',
      previousRoutes: null,
      previousReleaseId: null,
      previousReleasePort: null,
      candidatePort: null,
      rollbackOf: String(source._id),
      error: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const result = await this.db().collection('deplogramReleases').insertOne(doc);
    await this.enqueueRelease(String(result.insertedId), partnerId);
    const instance = await InstanceModel.findOne({ _id: source.instanceId, ...releaseInstanceScope(partnerId), deletedAt: null })
      .select({ hostname: 1 })
      .lean() as any;
    return this.publicRelease({ ...doc, _id: result.insertedId }, this.releaseUrl(instance, doc.routeLabel));
  }

  async get(releaseId: string, partnerId: string) {
    const release = await this.db().collection('deplogramReleases').findOne({
      _id: this.objectId(releaseId),
      partnerId,
    });
    if (!release) throw new NotFoundException('Release not found');
    const instance = await InstanceModel.findOne({
      _id: release.instanceId,
      partnerId,
      deletedAt: null,
    }).select({ hostname: 1 }).lean() as any;
    return this.releaseSnapshot(release, this.releaseUrl(instance, release.routeLabel), true);
  }

  private async releaseSnapshot(release: Document, url: string | null, includeLogs: boolean) {
    return {
      ...this.publicRelease({
        ...release,
        // Multiple projects share one free instance, so "live" is a property
        // of the release, not of the instance's single active pointer.
        isActive: release.status === 'ACTIVE',
      }, url),
      // Realtime command/output lines for the active build. Ephemeral: the
      // durable release document below only carries lifecycle events.
      logs: includeLogs ? await this.readLiveLogs(String(release._id)) : [],
    };
  }

  async hasStoredArtifacts(instanceId: string): Promise<boolean> {
    const release = await this.db().collection('deplogramReleases').findOne({
      instanceId,
      $or: [{ artifactFileId: { $type: 'string' } }, { sourceArtifactFileId: { $type: 'string' } }],
    }, { projection: { _id: 1 } });
    return Boolean(release);
  }

  async getArtifact(release: any): Promise<Buffer> {
    if (!release.artifactFileId || !release.artifactSha256) {
      throw new Error('A built immutable release artifact is not available');
    }
    return this.readVerifiedArtifact(release.artifactFileId, release.artifactSha256, release.instanceId, release.partnerId);
  }

  async getSourceArtifact(release: any): Promise<Buffer> {
    if (!release.sourceArtifactFileId || !release.sourceArtifactSha256) {
      throw new Error('Source artifact is not available for this release');
    }
    return this.readVerifiedArtifact(release.sourceArtifactFileId, release.sourceArtifactSha256, release.instanceId, release.partnerId);
  }

  private async readVerifiedArtifact(fileId: string, expectedSha256: string, instanceId: string, partnerId: string): Promise<Buffer> {
    let buffer: Buffer;
    if (fileId.startsWith('cluster:')) {
      buffer = await (await this.artifactStore(instanceId, partnerId)).get(fileId.slice('cluster:'.length));
    } else {
      const id = this.objectId(fileId);
      const file = await this.db().collection(`${this.bucketName}.files`).findOne(
        { _id: id },
        { projection: { 'metadata.clusterObjectKey': 1 } },
      );
      if (typeof file?.metadata?.clusterObjectKey === 'string') {
        buffer = await (await this.artifactStore(instanceId, partnerId)).get(file.metadata.clusterObjectKey);
      } else {
        const stream = this.bucket().openDownloadStream(id);
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        buffer = Buffer.concat(chunks);
      }
    }
    const actualSha = createHash('sha256').update(buffer).digest('hex');
    if (actualSha !== expectedSha256) throw new Error('Stored release artifact failed SHA-256 verification');
    return buffer;
  }

  private artifactKey(partnerId: string, deploymentId: string, kind: 'source' | 'release'): string {
    const owner = createHash('sha256').update(partnerId).digest('hex');
    const deployment = createHash('sha256').update(deploymentId).digest('hex');
    return `artifacts/${owner}/${deployment}/${kind}.tar.gz`;
  }

  private legacyArtifact(partnerId: string, deploymentId: string, kind: 'source' | 'release') {
    return this.db().collection(`${this.bucketName}.files`).findOne({
      'metadata.partnerId': partnerId,
      'metadata.deploymentId': deploymentId,
      'metadata.artifactKind': kind,
      'metadata.immutable': true,
    });
  }

  private artifactStore(instanceId: string, partnerId: string) {
    return clusterStorageForInstance(instanceId, 'CLUSTER_ARTIFACT_BUCKET', releaseInstanceScope(partnerId));
  }

  private async putImmutableArtifact(store: ClusterObjectStore, key: string, buffer: Buffer, checksum: string): Promise<string> {
    let conflict: ObjectStoreError | undefined;
    try {
      await store.put(key, buffer, checksum);
    } catch (error) {
      if (!(error instanceof ObjectStoreError) || ![409, 412].includes(error.status)) throw error;
      conflict = error;
    }
    const stored = await store.head(key);
    if (!stored) throw conflict ?? new Error('Stored build artifact could not be confirmed.');
    if (stored.checksum !== checksum || stored.size !== buffer.length) {
      if (conflict) throw new ConflictException('A different immutable artifact already exists for this deployment');
      throw new Error('Stored build artifact size or checksum metadata did not match.');
    }
    return `cluster:${key}`;
  }

  private async storeSourceArtifact(
    partnerId: string,
    deploymentId: string,
    instanceId: string,
    buffer: Buffer,
    sha256: string,
  ): Promise<string> {
    const legacy = await this.legacyArtifact(partnerId, deploymentId, 'source');
    if (legacy) {
      if (legacy.metadata?.sha256 !== sha256) {
        throw new ConflictException('A different immutable source artifact already exists for this deployment');
      }
      await this.readVerifiedArtifact(String(legacy._id), sha256, instanceId, partnerId);
      return String(legacy._id);
    }
    return this.putImmutableArtifact(await this.artifactStore(instanceId, partnerId), this.artifactKey(partnerId, deploymentId, 'source'), buffer, sha256);
  }

  async findStoredBuiltArtifact(release: any, partnerId: string): Promise<{
    artifactFileId: string;
    artifactSha256: string;
    artifactBytes: number;
  } | null> {
    const legacy = await this.legacyArtifact(partnerId, release.deploymentId, 'release');
    const key = this.artifactKey(partnerId, release.deploymentId, 'release');
    const stored = legacy ? undefined : await (await this.artifactStore(release.instanceId, partnerId)).head(key);
    if (!legacy && !stored) return null;
    const artifactFileId = legacy ? String(legacy._id) : `cluster:${key}`;
    const artifactSha256 = String(legacy?.metadata?.sha256 ?? stored?.checksum ?? '');
    if (!/^[a-f0-9]{64}$/i.test(artifactSha256)) {
      throw new Error('Stored built artifact is missing its SHA-256 metadata');
    }
    const verified = await this.readVerifiedArtifact(artifactFileId, artifactSha256, release.instanceId, partnerId);
    const artifact = { artifactFileId, artifactSha256, artifactBytes: verified.length };
    await this.update(String(release._id), partnerId, artifact);
    return artifact;
  }

  /** Copy a verified stored archive into the guest's staging path. Legacy GridFS
   * snapshots still use the existing verified buffer path. */
  async restoreReleaseArtifactOnGuest(release: any, built: boolean, archivePath: string, ssh: SshSession) {
    const fileId = built ? release.artifactFileId : release.sourceArtifactFileId;
    const checksum = built ? release.artifactSha256 : release.sourceArtifactSha256;
    if (typeof fileId === 'string' && fileId.startsWith('cluster:')) {
      const key = fileId.slice('cluster:'.length);
      const owner = createHash('sha256').update(String(release.partnerId)).digest('hex');
      if (!/^artifacts\/[a-f0-9]{64}\/[a-f0-9]{64}\/(source|release)\.tar\.gz$/.test(key) ||
          !key.startsWith(`artifacts/${owner}/`) || !key.endsWith(built ? '/release.tar.gz' : '/source.tar.gz')) {
        throw new Error('Invalid stored release artifact key');
      }
      const sourcePath = `/opt/nairacloud/storage/CLUSTER_ARTIFACT_BUCKET/${key}`;
      const command = guestArtifactRestoreCommand(sourcePath, archivePath, checksum, built ? 512 * 1024 * 1024 : MAX_ARTIFACT_BYTES);
      const result = await ssh.exec(command, 120_000, { enableGroqObserver: false });
      if (result.code !== 0) throw new Error('Stored release artifact failed guest checksum or size verification');
      return;
    }
    const artifact = built ? await this.getArtifact(release) : await this.getSourceArtifact(release);
    await ssh.writeFile(archivePath, artifact);
  }

  /** Store the immutable archive on its own guest, eliminating the SSH round trip. */
  async storeBuiltArtifactOnGuest(release: any, partnerId: string, archivePath: string, ssh: SshSession) {
    // Keep compatibility with releases originally persisted in legacy GridFS.
    if (await this.legacyArtifact(partnerId, release.deploymentId, 'release')) {
      return this.storeBuiltArtifact(release, partnerId, await ssh.readFile(archivePath));
    }
    const key = this.artifactKey(partnerId, release.deploymentId, 'release');
    const destination = `/opt/nairacloud/storage/CLUSTER_ARTIFACT_BUCKET/${key}`;
    const committed = await ssh.exec(guestArtifactCommitCommand(archivePath, destination), 120_000, { enableGroqObserver: false });
    if (committed.code !== 0) throw new Error('Could not commit immutable built artifact on the guest');
    const artifact = { artifactFileId: `cluster:${key}`, ...parseGuestArtifactCommit(committed.out) };
    await this.update(String(release._id), partnerId, artifact);
    return artifact;
  }

  async storeBuiltArtifact(
    release: any,
    partnerId: string,
    buffer: Buffer,
  ): Promise<{ artifactFileId: string; artifactSha256: string; artifactBytes: number }> {
    if (!buffer.length || buffer.length > 512 * 1024 * 1024) {
      throw new Error('Built release artifact must be between 1 byte and 512 MiB');
    }
    const artifactSha256 = createHash('sha256').update(buffer).digest('hex');
    const legacy = await this.legacyArtifact(partnerId, release.deploymentId, 'release');
    if (legacy && legacy.metadata?.sha256 !== artifactSha256) {
      throw new ConflictException('A different immutable built artifact already exists for this deployment');
    }
    const artifactFileId = legacy
      ? String(legacy._id)
      : await this.putImmutableArtifact(await this.artifactStore(release.instanceId, partnerId), this.artifactKey(partnerId, release.deploymentId, 'release'), buffer, artifactSha256);
    const artifact = { artifactFileId, artifactSha256, artifactBytes: buffer.length };
    await this.update(String(release._id), partnerId, artifact);
    return artifact;
  }

  async findForWorker(releaseId: string, partnerId: string) {
    const release = await this.db().collection('deplogramReleases').findOne({
      _id: this.objectId(releaseId),
      partnerId,
    });
    if (!release) throw new NotFoundException('Release not found');
    return release;
  }

  /**
   * The last live release for one project on a shared instance. A new deploy
   * only supersedes/stops the previous process of the same project; releases
   * belonging to other projects on the same instance stay live.
   */
  async findActiveForProject(instanceId: string, projectId: string, excludeReleaseId?: string) {
    const filter: Record<string, unknown> = { instanceId, projectId, status: 'ACTIVE' };
    if (excludeReleaseId) filter._id = { $ne: this.objectId(excludeReleaseId) };
    return this.db()
      .collection('deplogramReleases')
      .findOne(filter, { sort: { activatedAt: -1, createdAt: -1 } });
  }

  async update(releaseId: string, partnerId: string, updates: Record<string, unknown>) {
    await this.db().collection('deplogramReleases').updateOne(
      { _id: this.objectId(releaseId), partnerId },
      { $set: { ...updates, updatedAt: new Date() } },
    );
  }

  async updateInProgress(releaseId: string, partnerId: string, updates: Record<string, unknown>): Promise<boolean> {
    const result = await this.db().collection('deplogramReleases').updateOne(
      { _id: this.objectId(releaseId), partnerId, status: { $in: ['PENDING', 'RUNNING', 'RETRYING'] } },
      { $set: { ...updates, updatedAt: new Date() } },
    );
    return result.matchedCount === 1;
  }

  /** Append one build/runtime event without mixing `$push` into a `$set` update. */
  async pushEvent(releaseId: string, partnerId: string, event: Record<string, unknown>) {
    await this.db().collection('deplogramReleases').updateOne(
      { _id: this.objectId(releaseId), partnerId },
      { $push: { events: event }, $set: { updatedAt: new Date() } } as Record<string, unknown>,
    );
  }

  private validate(input: SubmitReleaseInput): void {
    if (!RELEASE_ID_RE.test(input.deploymentId)) throw new ConflictException('Invalid deployment ID');
    if (!input.instanceId || input.instanceId.length > 128) throw new ConflictException('Invalid instance ID');
    if (!input.projectId || input.projectId.length > 128) throw new ConflictException('Invalid Deplogram project ID');
    if (!SHA256_RE.test(input.sha256)) throw new ConflictException('SHA-256 must be a 64-character hex digest');
    const { artifactBase64 } = input;
    if (
      typeof artifactBase64 !== 'string' ||
      artifactBase64.length > Math.ceil(MAX_ARTIFACT_BYTES / 3) * 4 ||
      artifactBase64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(artifactBase64)
    ) {
      throw new ConflictException('Artifact must be valid base64 and must not exceed 25 MiB');
    }
    if (!input.startCommand || input.startCommand.length > 1000) throw new ConflictException('Invalid start command');
    const env = input.env ?? {};
    if (!env || typeof env !== 'object' || Array.isArray(env) || Object.keys(env).length > 200) {
      throw new ConflictException('Environment must be an object with at most 200 variables');
    }
    for (const [key, value] of Object.entries(env)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(key) || typeof value !== 'string' || value.length > 16_384 || value.includes('\0')) {
        throw new ConflictException(`Invalid environment variable: ${key}`);
      }
    }
    if (input.installCommand && input.installCommand.length > 2000) throw new ConflictException('Install command is too long');
    if (input.buildCommand && input.buildCommand.length > 2000) throw new ConflictException('Build command is too long');
    if (input.outputDirectory && (
      input.outputDirectory.length > 256 ||
      input.outputDirectory.startsWith('/') ||
      input.outputDirectory.split(/[\\/]/).some((part) => part === '..' || part === '.' || !/^[A-Za-z0-9._-]+$/.test(part))
    )) throw new ConflictException('Output directory must be a safe relative path');
    if (input.rootDirectory && (
      input.rootDirectory.length > 256 ||
      input.rootDirectory.startsWith('/') ||
      input.rootDirectory.split(/[\\/]/).some((part) => part === '..' || part === '.')
    )) throw new ConflictException('Root directory must be a safe relative path');
    if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
      throw new ConflictException('Application port must be between 1024 and 65535');
    }
    const path = input.healthPath ?? '/';
    if (!path.startsWith('/') || path.length > 256 || /[\r\n]/.test(path)) {
      throw new ConflictException('Health path must be a local absolute path');
    }
  }

  private objectId(value: string): ObjectId {
    if (!ObjectId.isValid(value)) throw new NotFoundException('Release not found');
    return new ObjectId(value);
  }

  private async instanceHostname(instanceId: string, partnerId: string): Promise<string | null> {
    const instance = await InstanceModel.findOne({ _id: instanceId, ...releaseInstanceScope(partnerId), deletedAt: null })
      .select({ hostname: 1 })
      .lean() as any;
    return instance?.hostname ? String(instance.hostname) : null;
  }

  /** Public URL for one project's route on a (possibly shared) instance. */
  private releaseUrl(instance: any, routeLabel?: string | null): string | null {
    const hostname = String(instance?.hostname ?? '').trim().toLowerCase();
    if (!hostname || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(hostname)) return null;
    const label = String(routeLabel ?? '').trim().toLowerCase() || 'web';
    const host = platformRouteHostname(label, hostname);
    return host ? `https://${host}` : this.instanceUrl(instance);
  }

  private instanceUrl(instance: any): string | null {
    const hostname = String(instance?.hostname ?? '').trim().toLowerCase();
    if (!hostname || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(hostname)) return null;
    return `https://${hostname}.nairacloud.xyz`;
  }

  /** Sanitize a project name into a valid DNS hostname label. */
  private sanitizeHostname(name: string): string {
    return String(name ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 63)
      || 'app';
  }

  private publicRelease(release: any, url: string | null = null) {
    return {
      id: String(release._id),
      deploymentId: release.deploymentId,
      instanceId: release.instanceId,
      routeLabel: release.routeLabel ?? null,
      url,
      artifactSha256: release.artifactSha256 ?? release.sourceArtifactSha256 ?? null,
      artifactBytes: release.artifactBytes ?? null,
      status: release.status,
      isActive: release.isActive === true,
      error: release.error ?? null,
      // Build/runtime lifecycle events are consumed by Deplogram's live log
      // views. Without them the release looks healthy but its log is empty.
      events: release.events ?? [],
      createdAt: release.createdAt,
      updatedAt: release.updatedAt,
    };
  }
}
