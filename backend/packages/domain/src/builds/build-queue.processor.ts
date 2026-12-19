import { isIP } from 'node:net';
import { isAccountRelease, releaseInstanceScope } from './release-instance-scope';
import { deferContendedRelease, ReleaseContentionError, ReleaseLockBusyError, WorkspaceAdmissionBusyError } from './release-contention';
import { buildWorkerConcurrency } from './worker-capacity';
import { GUEST_ARCHIVE_VALIDATED, guestArchiveValidationCommand, guestArtifactArchiveCommand, guestBuiltArchiveValidationCommand, projectNpmCache, stripArchiveTopLevel } from './release-performance';
import { commandExitDetail, commandFailureMessage } from './release-failure';
import { guestSshEndpoint } from '../guest-cluster-storage';
import { InjectQueue, OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Job, type Queue } from 'bullmq';
import { JOBS, QUEUES } from '@nairacloud/common';
import { aes256GcmDecrypt } from '@nairacloud/common';
import { BuildJobModel, InstanceModel, InstanceStatus, NodeModel, PlanModel } from '@nairacloud/mongoose';
import { AdapterRegistry } from '@nairacloud/provider-adapter';
import { PlatformDnsService } from '../platform-dns/platform-dns.service';
import { normalizeRoutes, hostsForRoute, platformRouteHostname, type SiteRoute } from '../instances/site-routes';
import { ReleaseDeploymentsService } from './release-deployments.service';
import { SshSession, SshLiveEvent } from '../nodes/onboarding/ssh-executor';
import { ProvisioningService } from '../provisioning/provisioning.service';
import { LogsService } from '../logs/logs.service';
import { BillingService } from '../billing/billing.service';

const NODE_RUNTIME_CHECK = "command -v npm >/dev/null && node -e 'process.exit(Number(process.versions.node.split(\".\")[0]) >= 22 ? 0 : 1)'";
const NODE_RUNTIME_INSTALL = [
  'set -eu',
  'export DEBIAN_FRONTEND=noninteractive',
  'apt-get update -qq',
  'apt-get -o DPkg::Lock::Timeout=180 install -y -qq --no-install-recommends ca-certificates curl gnupg',
  'installer=$(mktemp)',
  "trap 'rm -f -- \"$installer\"' EXIT",
  'curl -fsSL --max-time 60 https://deb.nodesource.com/setup_22.x -o "$installer"',
  'bash "$installer"',
  'apt-get -o DPkg::Lock::Timeout=180 install -y -qq --no-install-recommends nodejs',
  NODE_RUNTIME_CHECK,
].join('\n');

const BUILD_TIMEOUT_MS = 300_000;
const INSTANCE_READY_TIMEOUT_MS = 300_000;
const INSTANCE_READY_POLL_MS = 2_000;
/** A runtime tail is refreshed by the worker; cap a single SSH channel at 24h. */
const RUNTIME_TAIL_TIMEOUT_MS = 24 * 60 * 60 * 1000;
const RUNTIME_TAIL_HEARTBEAT_MS = 30_000;

type ReleaseLiveLogWriter = {
  step: (step: 'clone' | 'install' | 'build' | 'deploy' | 'runtime') => void;
  command: (command: string) => void;
  write: (text: string) => void;
  flush: () => Promise<void>;
  close: () => Promise<void>;
};

type RuntimeTail = { stop: () => void };

@Processor(QUEUES.BUILDS, { concurrency: buildWorkerConcurrency(process.env.BUILD_WORKER_CONCURRENCY) })
export class BuildQueueProcessor extends WorkerHost implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BuildQueueProcessor.name);
  /** One app-log tail per instance; a new release replaces the old stream. */
  private readonly runtimeTails = new Map<string, RuntimeTail>();

  constructor(
    private readonly provisioning: ProvisioningService,
    private readonly logs: LogsService,
    private readonly billing: BillingService,
    private readonly releases: ReleaseDeploymentsService,
    private readonly adapters: AdapterRegistry,
    private readonly config: ConfigService,
    private readonly platformDns: PlatformDnsService,
    @InjectQueue(QUEUES.BUILDS) private readonly builds: Queue,
  ) {
    super();
  }

  onApplicationBootstrap(): void {
    // Let MongoDB/Redis finish connecting and avoid racing an in-flight job.
    const timer = setTimeout(() => {
      void this.rehydrateRuntimeTails();
    }, 15_000);
    timer.unref?.();
  }

  onModuleDestroy(): void {
    for (const tail of this.runtimeTails.values()) tail.stop();
    this.runtimeTails.clear();
  }

  async process(job: Job<{ buildId?: string; instanceId?: string; releaseId?: string; partnerId?: string }>, token?: string): Promise<void> {
    if (job.name === JOBS.DEPLOY_RELEASE) {
      try {
        if (!job.data.releaseId || !job.data.partnerId) throw new Error('Release job is missing its release or partner ID');
        const maxAttempts = Number(job.opts.attempts ?? 1);
        const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;
        await this.runReleaseDeployment(job.data.releaseId, job.data.partnerId, isFinalAttempt);
      } catch (err) {
        if (err instanceof ReleaseContentionError) {
          await deferContendedRelease(job, token, err);
        }
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(`release deployment failed: release=${job.data.releaseId ?? 'unknown'} error=${message}`);
        const { releaseId, partnerId } = job.data;
        const hasRetry = job.attemptsMade + 1 < Number(job.opts.attempts ?? 1);
        if (releaseId && partnerId && hasRetry) {
          // The terminal event checks the route before finalizing a failed job.
          const changed = await this.releases.updateInProgress(releaseId, partnerId, {
            status: 'RETRYING',
            error: message.slice(0, 2000),
          }).catch(() => false);
          if (changed) {
            await InstanceModel.updateOne(
              { ...releaseInstanceScope(partnerId), deplogramPendingReleaseId: releaseId, deplogramActiveReleaseId: { $ne: releaseId } },
              { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
            ).catch(() => undefined);
          }
        }
        throw err;
      }
      return;
    }

    const { buildId, instanceId: inputInstanceId } = job.data;
    if (!buildId) throw new Error('Build job is missing its build ID');
    this.logger.log(`build job started: build=${buildId} instance=${inputInstanceId ?? 'new'}`);
    try {
      await this.runBuild(buildId, inputInstanceId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`build job failed: build=${buildId} error=${message}`);
      throw err;
    }
  }

  @OnWorkerEvent('failed')
  async onJobFailed(job: Job<{ releaseId?: string; partnerId?: string }> | undefined, error: Error): Promise<void> {
    if (!job || job.name !== JOBS.DEPLOY_RELEASE) return;
    const { releaseId, partnerId } = job.data ?? {};
    if (!releaseId || !partnerId) return;
    try {
      // BullMQ also emits this event when a retry has been scheduled.
      if (await job.getState() !== 'failed') return;
      const release = await this.releases.findForWorker(releaseId, partnerId);
      if (!['PENDING', 'RUNNING', 'RETRYING'].includes(release.status)) return;
      const instance = await InstanceModel.findOne({
        _id: release.instanceId, ...releaseInstanceScope(partnerId), deletedAt: null,
      }).select({ deplogramPendingReleaseId: 1, deplogramActiveReleaseId: 1 })
        .lean<{ deplogramPendingReleaseId?: string; deplogramActiveReleaseId?: string } | null>();
      const committed = instance?.deplogramActiveReleaseId === releaseId;
      // A stalled worker holding the lock may have changed the edge route
      // before dying. Keep the lock until the operator verifies routing.
      const needsRecovery = !committed && instance?.deplogramPendingReleaseId === releaseId;
      const changed = await this.releases.updateInProgress(releaseId, partnerId, committed
        ? { status: 'ACTIVE', error: null, activatedAt: release.activatedAt ?? new Date() }
        : {
          status: needsRecovery ? 'RECOVERY_REQUIRED' : 'FAILED',
          error: `Deployment job failed: ${error.message}`.slice(0, 2000),
        });
      if (changed && committed) {
        await InstanceModel.updateOne(
          { _id: release.instanceId, ...releaseInstanceScope(partnerId), deplogramPendingReleaseId: releaseId },
          { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
        );
      }
    } catch (err) {
      this.logger.warn(
        `Could not finalize failed release ${releaseId}: ${err instanceof Error ? err.message : 'unknown error'}`,
      );
    }
  }

  private async pendingReleaseBlocksActivation(releaseId: string, partnerId: string): Promise<boolean> {
    const job = await this.builds.getJob(`deplogram-release-${releaseId}`);
    if (job && ['waiting', 'active', 'delayed', 'waiting-children', 'prioritized'].includes(await job.getState())) {
      return true;
    }
    const release = await this.releases.findForWorker(releaseId, partnerId);
    if (release.status === 'RECOVERY_REQUIRED') throw new Error('Another deployment requires manual route recovery');
    if (release.status !== 'RUNNING') return false;
    await this.releases.updateInProgress(releaseId, partnerId, {
      status: 'RECOVERY_REQUIRED', error: 'Deployment job disappeared during activation',
    });
    throw new Error('Another deployment requires manual route recovery');
  }

  private async runBuild(buildId: string, inputInstanceId?: string): Promise<void> {
    const build = await this.getBuild(buildId);
    if (!build) {
      throw new Error('Build not found');
    }
    if (build.status === 'CANCELED') {
      this.logger.log(`build canceled: build=${buildId}`);
      return;
    }
    if (!build.plan) {
      throw new Error('Build has no plan');
    }

    if (inputInstanceId && inputInstanceId !== build.instanceId) {
      await this.failBuild(buildId, 'Queue target does not match the recorded build target');
      return;
    }
    const instanceId = build.instanceId;
    let instance = instanceId
      ? (await InstanceModel.findOne({ _id: instanceId, partnerId: build.partnerId, deletedAt: null }).lean()) as any
      : null;
    if (instanceId && !instance) {
      await this.failBuild(buildId, 'Build target not found for this partner');
      return;
    }

    if (!instance || instance.status !== InstanceStatus.RUNNING) {
      const planId = build.plan.id ?? build.plan._id;
      if (!planId) {
        await this.failBuild(buildId, 'Build has no valid plan');
        return;
      }
      this.logger.log(`ensuring instance for build=${buildId}`);
      const target = await this.provisionOrRebuildBuildInstance(build, String(planId), instance);
      instance = await this.waitForInstanceReady(target, build.partnerId);
      if (!instance) {
        await this.failBuild(buildId, 'Instance failed to become ready');
        return;
      }
    }

    await this.executeBuild(build, instance);
  }


  /**
   * Deploy a pre-built immutable artifact from storage. The previous process
   * and edge route stay live while the candidate is staged on a separate port.
   */
  private async runReleaseDeployment(
    releaseId: string,
    partnerId: string,
    isFinalAttempt: boolean,
  ): Promise<void> {
    const release = await this.releases.findForWorker(releaseId, partnerId);
    if (release.status === 'ACTIVE' || release.status === 'SUPERSEDED') return;
    if (release.status === 'RECOVERY_REQUIRED') throw new Error('This release requires manual route recovery');

    const instance = await InstanceModel.findOne({
      _id: release.instanceId,
      ...releaseInstanceScope(partnerId),
      // A free-tier workspace shares one instance between several projects, so
      // the instance is not owned by a single deplogramProjectId.
      deletedAt: null,
      status: InstanceStatus.RUNNING,
    }).lean() as any;
    if (!instance) throw new Error('Target instance is not running or is not owned by this partner');

    const admission = await this.releases.acquireWorkspaceAdmission(
      instance, partnerId, (message) => this.logger.warn(message),
    );
    if (!admission) throw new WorkspaceAdmissionBusyError();
    try {
      await this.activateRelease(release, instance, partnerId, isFinalAttempt);
    } finally {
      await admission.release();
    }
  }

  private async activateRelease(
    release: Awaited<ReturnType<ReleaseDeploymentsService['findForWorker']>>,
    instance: any,
    partnerId: string,
    isFinalAttempt: boolean,
  ): Promise<void> {

    // Recover from a release that crashed or exhausted its retries while
    // holding the instance lock. Only a release whose job is still queued or
    // running may block a new activation; anything else is stale state.
    const pendingId = instance.deplogramPendingReleaseId
      ? String(instance.deplogramPendingReleaseId)
      : null;
    if (pendingId && pendingId !== String(release._id)) {
      if (!(await this.pendingReleaseBlocksActivation(pendingId, partnerId))) {
        await InstanceModel.updateOne(
          { _id: instance._id, ...releaseInstanceScope(partnerId), deplogramPendingReleaseId: pendingId },
          { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
        );
        instance.deplogramPendingReleaseId = null;
      }
    }

    // A previous worker attempt may have switched the edge route and committed
    // the instance pointer, then crashed before persisting release.status=ACTIVE.
    // The pointer is only committed after the candidate passed health checks;
    // finalize that release instead of treating itself as its own predecessor.
    if (instance.deplogramActiveReleaseId === String(release._id)) {
      await this.releases.update(String(release._id), partnerId, {
        status: 'ACTIVE',
        activatedAt: release.activatedAt ?? new Date(),
        error: null,
      });
      await InstanceModel.updateOne(
        { _id: instance._id, ...releaseInstanceScope(partnerId), deplogramPendingReleaseId: String(release._id) },
        { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
      );
      return;
    }

    const node = instance.nodeId
      ? await NodeModel.findOne({ _id: instance.nodeId }).lean() as any
      : null;
    if (!node?.agentUrl || !node?.agentHmacSecret) throw new Error('Target instance node has no configured agent connection');
    const { host: sshHost, port: sshPort } = guestSshEndpoint(instance, node);
    const guestIp = String(instance.ip ?? '');
    const addressFamily = isIP(guestIp);
    const healthHost = addressFamily === 6 ? `[${guestIp}]` : addressFamily === 4 ? guestIp : '127.0.0.1';

    const releaseKey = String(release._id);
    const releaseDir = `/opt/nairacloud/deplogram/releases/${releaseKey}`;
    const pidPath = `${releaseDir}/app.pid`;

    // A compare-and-set lock serializes deployments on one instance. A second
    // project is returned to the delayed queue, freeing the worker for other
    // customers while the current release remains in control.
    const locked = await this.acquireInstanceLock(instance, partnerId, releaseKey);

    // Use the document returned by the lock operation, not the earlier read:
    // a release may have completed between the initial read and lock acquisition.
    const lockedInstance = locked as any;
    // Guarantee this project never takes another project's live route. Two
    // concurrent submissions may have computed the same label before either
    // release existed; the check runs now, when both records are visible.
    const originalRoutes = normalizeRoutes(lockedInstance.routes, {
      webOriginPort: lockedInstance.webOriginPort,
      customDomains: release.customDomains,
    });
    const instanceActiveBefore = lockedInstance.deplogramActiveReleaseId ?? null;
    // Only the previous release of THIS project is superseded/stopped. Other
    // projects sharing the same free instance keep serving traffic.
    const previousForProject = await this.releases.findActiveForProject(
      String(lockedInstance._id ?? lockedInstance.id),
      release.projectId,
      releaseKey,
    );
    const reservedLabels = isAccountRelease(partnerId)
      ? originalRoutes.filter((route) => route.label !== previousForProject?.routeLabel).map((route) => route.label)
      : [];
    const routeLabel = await this.releases.ensureExclusiveRouteLabel(release, partnerId, reservedLabels);
    if (!platformRouteHostname(routeLabel, instance.hostname)) {
      throw new Error('The deployment route and instance hostname are too long for a public URL');
    }
    const previousReleaseId = previousForProject ? String(previousForProject._id) : null;
    const previousReleasePort = previousForProject?.candidatePort
      ? Number(previousForProject.candidatePort)
      : null;
    const previousRoutes = originalRoutes.map((route) => ({
      ...route,
      customDomains: [...(route.customDomains ?? [])],
    }));

    // Emit clone event — source archive is being extracted onto the instance.
    await this.addReleaseEvent(releaseKey, partnerId, 'clone', 'running', 'Fetching source archive');

    let ssh: SshSession | null = null;
    let edgeAdapter: any = null;
    let edgeRef: any = null;
    let activationAttempted = false;
    let liveLog: ReleaseLiveLogWriter | null = null;
    let liveFailureNoted = false;

    try {
    let candidatePort = Number(release.candidatePort) || this.candidatePort(releaseKey);
    const archivePath = `/tmp/deplogram-${releaseKey}.tar.gz`;
    const pidPath = `${releaseDir}/app.pid`;
    const logPath = `${releaseDir}/app.log`;
    const envFilePath = `/opt/nairacloud/deplogram/env/${releaseKey}.env`;
    const builtArchivePath = `/tmp/deplogram-${releaseKey}.release.tar.gz`;

    await this.releases.update(releaseKey, partnerId, {
        status: 'RUNNING',
        previousReleaseId,
        previousReleasePort,
        previousRoutes,
        candidatePort,
        error: null,
      });

      const rootPassword = this.decryptRootPassword(instance);
      if (!rootPassword) throw new Error('Could not decrypt target instance SSH credentials');
      ssh = new SshSession();
      await ssh.connect({
        host: sshHost,
        port: sshPort,
        user: 'root',
        password: rootPassword,
        timeoutMs: BUILD_TIMEOUT_MS,
      });

      let environment: Record<string, string> = {};
      if (release.envEnc) {
        environment = JSON.parse(aes256GcmDecrypt(
          String(release.envEnc),
          this.config.getOrThrow<string>('ONBOARD_ENC_KEY'),
        ));
      }
      if (!environment || typeof environment !== 'object' || Array.isArray(environment)) {
        throw new Error('Stored release environment is invalid');
      }
      liveLog = this.createReleaseLiveLog(releaseKey, partnerId, [
        ...Object.values(environment).filter((value): value is string => typeof value === 'string'),
        rootPassword,
      ]);
      liveLog.command(`# release ${releaseKey} on ${sshHost}:${sshPort}`);
      const envFile = Object.entries(environment)
        .map(([key, value]) => {
          if (!/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(key) || typeof value !== 'string' || value.includes('\0')) {
            throw new Error(`Invalid stored environment variable: ${key}`);
          }
          return `${key}=${this.shellQuote(value)}`;
        })
        .join('\n');
      await ssh.mustExec(`mkdir -p /opt/nairacloud/deplogram/env && chmod 700 /opt/nairacloud/deplogram/env`, 15_000);
      await ssh.writeFile(envFilePath, envFile);
      await ssh.mustExec(`chmod 600 ${this.shellQuote(envFilePath)}`, 10_000);

      // Detect a candidate left healthy by a previous worker attempt before
      // touching its directory. This makes retries safe after a process restart.
      const initialPid = await ssh.exec(
        `test -s ${this.shellQuote(pidPath)} && kill -0 "$(cat ${this.shellQuote(pidPath)})"`,
        5_000,
        { enableGroqObserver: false },
      );
      let candidateAlreadyHealthy = false;
      if (initialPid.code === 0) {
        const probe = await ssh.exec(
          `curl -fsS --max-time 2 ${this.shellQuote(`http://${healthHost}:${candidatePort}${release.healthPath || '/'}`)} >/dev/null`,
          5_000,
          { enableGroqObserver: false },
        );
        candidateAlreadyHealthy = probe.code === 0;
      }

      if (!candidateAlreadyHealthy) {
        if (initialPid.code === 0) {
          await ssh.exec(`kill "$(cat ${this.shellQuote(pidPath)})" 2>/dev/null || true`, 10_000, { enableGroqObserver: false });
        }
        // If the deterministic port is occupied by another process, find and
        // persist a free candidate port before starting anything.
        for (let offset = 0; offset < 12000; offset += 1) {
          const candidate = 31000 + ((candidatePort - 31000 + offset) % 12000);
        const occupied = await ssh.exec(
          `ss -ltnH | grep -E '[:.]${candidate}([[:space:]]|$)'`,
          2_000,
          { enableGroqObserver: false },
        );
          if (occupied.code !== 0) {
            candidatePort = candidate;
            break;
          }
          if (offset === 11999) throw new Error('No free candidate application port is available');
        }
        await this.releases.update(releaseKey, partnerId, { candidatePort });
        await ssh.mustExec(`rm -rf ${this.shellQuote(releaseDir)} && mkdir -p ${this.shellQuote(releaseDir)}`, 15_000);

        // First execution consumes the source snapshot. Once a built snapshot
        // exists (including after a retry), restore that immutable output and
        // never execute the build command again.
        if (!release.artifactFileId || !release.artifactSha256) {
          const recovered = await this.releases.findStoredBuiltArtifact(release, partnerId);
          if (recovered) Object.assign(release, recovered);
        }
        const hasBuiltArtifact = Boolean(release.artifactFileId && release.artifactSha256);
        await this.releases.restoreReleaseArtifactOnGuest(release, hasBuiltArtifact, archivePath, ssh);

        const validationCommand = hasBuiltArtifact
          ? guestBuiltArchiveValidationCommand(archivePath)
          : guestArchiveValidationCommand(archivePath);
        const validation = await ssh.exec(validationCommand, hasBuiltArtifact ? BUILD_TIMEOUT_MS : 60_000, {
          enableGroqObserver: false,
        });
        if (validation.code !== 0 || !validation.out.trimEnd().endsWith(GUEST_ARCHIVE_VALIDATED)) {
          throw new Error(`Artifact validation failed: ${validation.out.slice(-500)}`);
        }
        // Extract the source snapshot into the release directory. When the
        // archive has a single top-level folder, strip it so rootDirectory
        // paths line up with the repository layout.
        liveLog?.step('clone');
        liveLog?.command(`tar --no-same-owner --no-same-permissions ${stripArchiveTopLevel(release.stripTopLevel === true, hasBuiltArtifact) ? '--strip-components=1 ' : ''}-xzf ${archivePath} -C ${releaseDir}`);
        await ssh.mustExec(
          `tar --no-same-owner --no-same-permissions ${stripArchiveTopLevel(release.stripTopLevel === true, hasBuiltArtifact) ? '--strip-components=1' : ''} -xzf ${this.shellQuote(archivePath)} -C ${this.shellQuote(releaseDir)} && rm -f ${this.shellQuote(archivePath)}`,
          120_000,
        );

        await this.addReleaseEvent(releaseKey, partnerId, 'clone', 'succeeded', 'Source archive extracted');

        const appDirectory = release.rootDirectory
          ? `${releaseDir}/${release.rootDirectory}`
          : releaseDir;

        // A Node project needs its dependencies even when the client only sent
        // a start command. Default the install step instead of failing later
        // with a missing node_modules directory.
        const hasPackageJson = (
          await ssh.exec(`test -f ${this.shellQuote(`${appDirectory}/package.json`)}`, 10_000, { enableGroqObserver: false })
        ).code === 0;

        // Fresh instances start from a minimal Ubuntu image without a language
        // runtime. Install Node.js on demand so a JavaScript deployment does not
        // fail with exit code 127 (command not found).
        const needsNode = (
          hasPackageJson ||
          /^(npm|npx|yarn|pnpm|bun|node)\b/.test((release.installCommand ?? '').trim()) ||
          /^\(?(npm|npx|yarn|pnpm|bun|node)\b/.test((release.startCommand ?? '').trim())
        );
        if (needsNode) {
          // Every JavaScript release needs a current runtime. The distribution
          // packages are too old for modern dependencies (Ubuntu 22.04 still
          // ships Node 12, which cannot parse optional chaining), so the
          // NodeSource build is installed for partner and account releases
          // alike and the check rejects a preinstalled stale runtime.
          const nodeCheck = await ssh.exec(
            NODE_RUNTIME_CHECK,
            10_000,
            { enableGroqObserver: false },
          );
          if (nodeCheck.code !== 0) {
            await this.addReleaseEvent(releaseKey, partnerId, 'runtime', 'running', 'Installing Node.js runtime');
            liveLog?.step('runtime');
            liveLog?.command('# Installing the Node.js runtime and npm');
            const runtimeInstall = await ssh.exec(
              NODE_RUNTIME_INSTALL,
              600_000,
              {
                enableGroqObserver: false,
                onLive: (event) => {
                  if (event.kind === 'chunk') liveLog?.write(event.text);
                },
              },
            );
            await liveLog?.flush();
            liveLog?.command(`# exit ${runtimeInstall.code}`);
            if (runtimeInstall.code !== 0) {
              const detail = commandExitDetail(runtimeInstall.code);
              const failure = commandFailureMessage('Node.js install', runtimeInstall.code);
              liveLog?.write(`${failure}\n`);
              liveFailureNoted = true;
              await this.addReleaseEvent(releaseKey, partnerId, 'runtime', 'failed', failure);
              throw new Error(`Could not install the Node.js runtime (exit code ${runtimeInstall.code}${detail ? `: ${detail}` : ''})`);
            }
            await this.addReleaseEvent(releaseKey, partnerId, 'runtime', 'succeeded', 'Node.js runtime installed');
          }
        }

        let installCommand = release.installCommand;
        if (!hasBuiltArtifact && !installCommand && hasPackageJson) {
          installCommand = 'if [ -f package-lock.json ] || [ -f npm-shrinkwrap.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund --prefer-offline; fi';
        }
        if (!hasBuiltArtifact && installCommand) {
          await this.addReleaseEvent(releaseKey, partnerId, 'install', 'running', 'Installing dependencies');
          liveLog?.step('install');
          liveLog?.command(installCommand);
          // Use a persistent npm cache so repeat deploys of the same project
          // reuse downloaded packages instead of re-downloading them.
          const npmCache = projectNpmCache(partnerId, release.projectId);
          // Use a login shell so npm/node installed by nvm or a profile script
          // are on PATH. A non-login shell returns exit code 127 (not found).
          const installScript = `cd ${this.shellQuote(appDirectory)} && set -a && . ${this.shellQuote(envFilePath)} && set +a && mkdir -p ${this.shellQuote(npmCache)} && chmod 700 ${this.shellQuote(npmCache)} && export npm_config_cache=${this.shellQuote(npmCache)} npm_config_prefer_offline=true && ${installCommand}`;
          const install = await ssh.exec(
            `sh -lc ${this.shellQuote(installScript)}`,
            BUILD_TIMEOUT_MS,
            {
              enableGroqObserver: false,
              onLive: (event) => {
                if (event.kind === 'chunk') liveLog?.write(event.text);
              },
            },
          );
          await liveLog?.flush();
          liveLog?.command(`# exit ${install.code}`);
          if (install.code !== 0) {
            const detail = commandExitDetail(install.code);
            const failure = commandFailureMessage('Install', install.code);
            liveLog?.write(`${failure}\n`);
            liveFailureNoted = true;
            await this.addReleaseEvent(releaseKey, partnerId, 'install', 'failed', failure);
            throw new Error(`Release dependency installation failed with exit code ${install.code}${detail ? ` (${detail})` : ''}; application output was withheld to protect environment secrets`);
          }
          await this.addReleaseEvent(releaseKey, partnerId, 'install', 'succeeded', 'Dependencies installed');
        }

        let buildCommand = release.buildCommand;
        // Use the repository's build script for projects which leave Build
        // blank. A plain Node service can start without a build script.
        if (!hasBuiltArtifact && hasPackageJson && (!buildCommand || buildCommand.trim() === 'npm run build')) {
          const scriptCheck = await ssh.exec(
            `sh -lc ${this.shellQuote(`cd ${this.shellQuote(appDirectory)} && node -e "const s=(require('./package.json').scripts||{}); process.exit(s.build?0:1)"`)}`,
            10_000,
            { enableGroqObserver: false },
          );
          if (scriptCheck.code === 0) {
            buildCommand ??= 'npm run build';
          } else {
            buildCommand = null;
            await this.addReleaseEvent(releaseKey, partnerId, 'build', 'skipped', 'No build script in package.json');
          }
        }
        if (!hasBuiltArtifact && buildCommand) {
          await this.addReleaseEvent(releaseKey, partnerId, 'build', 'running', 'Running build command');
          liveLog?.step('build');
          liveLog?.command(buildCommand);
          const buildScript = `cd ${this.shellQuote(appDirectory)} && set -a && . ${this.shellQuote(envFilePath)} && set +a && ${buildCommand}`;
          const build = await ssh.exec(
            `sh -lc ${this.shellQuote(buildScript)}`,
            BUILD_TIMEOUT_MS,
            {
              enableGroqObserver: false,
              onLive: (event) => {
                if (event.kind === 'chunk') liveLog?.write(event.text);
              },
            },
          );
          await liveLog?.flush();
          liveLog?.command(`# exit ${build.code}`);
          if (build.code !== 0) {
            const detail = commandExitDetail(build.code);
            const failure = commandFailureMessage('Build', build.code);
            liveLog?.write(`${failure}\n`);
            liveFailureNoted = true;
            await this.addReleaseEvent(releaseKey, partnerId, 'build', 'failed', failure);
            throw new Error(`Release build failed with exit code ${build.code}${detail ? ` (${detail})` : ''}; application output was withheld to protect environment secrets`);
          }
          await this.addReleaseEvent(releaseKey, partnerId, 'build', 'succeeded', 'Build completed');
        }

        if (!hasBuiltArtifact && release.outputDirectory) {
          const outputBase = release.rootDirectory
            ? `${releaseDir}/${release.rootDirectory}`
            : releaseDir;
          const outputPath = `${outputBase}/${release.outputDirectory}`;
          const outputCheck = await ssh.exec(
            `test -d ${this.shellQuote(outputPath)} && test -n "$(find ${this.shellQuote(outputPath)} -mindepth 1 -maxdepth 1 -print -quit)"`,
            10_000,
            { enableGroqObserver: false },
          );
          if (outputCheck.code !== 0) {
            throw new Error(`Configured output directory '${release.outputDirectory}' does not exist or is empty after the build`);
          }
        }

        if (!hasBuiltArtifact) {
          // Freeze the exact post-build filesystem into cluster storage. A retry or
          // rollback will restore these bytes rather than rebuilding source.
          try {
            await ssh.mustExec(
              guestArtifactArchiveCommand(releaseDir, builtArchivePath),
              120_000,
            );
            // Fail now, with the reason, rather than during a later restore.
            const artifactValidation = await ssh.exec(guestBuiltArchiveValidationCommand(builtArchivePath), BUILD_TIMEOUT_MS, {
              enableGroqObserver: false,
            });
            if (artifactValidation.code !== 0 || !artifactValidation.out.trimEnd().endsWith(GUEST_ARCHIVE_VALIDATED)) {
              throw new Error(`Artifact validation failed: ${artifactValidation.out.slice(-500)}`);
            }
            const artifactStartedAt = Date.now();
            const stored = await this.releases.storeBuiltArtifactOnGuest(release, partnerId, builtArchivePath, ssh);
            this.logger.log(`release artifact persisted: release=${releaseKey} bytes=${stored.artifactBytes} elapsedMs=${Date.now() - artifactStartedAt}`);
            Object.assign(release, stored);
          } finally {
            await ssh.exec(`rm -f ${this.shellQuote(builtArchivePath)}`, 10_000, { enableGroqObserver: false }).catch(() => undefined);
          }
        }
      }

      const runDirectory = release.rootDirectory
        ? `${releaseDir}/${release.rootDirectory}`
        : releaseDir;
      // The node edge proxies to the guest's candidate port. Force the
      // conventional host binding so frameworks that honor HOST do not bind
      // only to loopback; a localhost-only process passes the local health
      // check but still produces a public 502 from the edge.
      const start = `cd ${this.shellQuote(runDirectory)} && set -a && . ${this.shellQuote(envFilePath)} && set +a && export PORT=${candidatePort} HOST=0.0.0.0 NODE_ENV=production && ${release.startCommand}`;
      if (!candidateAlreadyHealthy) {
        await this.addReleaseEvent(releaseKey, partnerId, 'deploy', 'running', 'Starting application');
        liveLog?.step('deploy');
        liveLog?.command(release.startCommand);
        const startResult = await ssh.exec(
          `nohup sh -lc ${this.shellQuote(start)} > ${this.shellQuote(logPath)} 2>&1 < /dev/null & echo $! > ${this.shellQuote(pidPath)}`,
          15_000,
          {
            enableGroqObserver: false,
            onLive: (event) => {
              if (event.kind === 'chunk') liveLog?.write(event.text);
            },
          },
        );
        await liveLog?.flush();
        liveLog?.command(`# started (exit ${startResult.code})`);
        await this.addReleaseEvent(releaseKey, partnerId, 'deploy', 'succeeded', 'Application started');
      }

      const healthUrl = `http://${healthHost}:${candidatePort}${release.healthPath || '/'}`;
      liveLog?.step('runtime');
      liveLog?.command(`curl -fsS --max-time 2 ${healthUrl}`);
      let healthy = false;
      // Poll every 500ms; a healthy app responds in the first probe. Give slow
      // cold starts up to 30 seconds before failing.
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const probe = await ssh.exec(
          `curl -fsS --max-time 2 ${this.shellQuote(healthUrl)} >/dev/null`,
          5_000,
          { enableGroqObserver: false },
        );
        if (probe.code === 0) {
          healthy = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      liveLog?.command(`# health check ${healthy ? 'passed' : 'failed'}`);
      // The app is detached and writes to app.log; surface its first output
      // lines so the deployment log shows what the process printed.
      const appLog = await ssh.exec(
        `tail -n 200 ${this.shellQuote(logPath)} 2>/dev/null || true`,
        10_000,
        { enableGroqObserver: false },
      );
      if (appLog.out) liveLog?.write(`${appLog.out}\n`);
      await liveLog?.flush();
      if (!healthy) {
        await this.addReleaseEvent(releaseKey, partnerId, 'runtime', 'failed', 'Health check failed');
        throw new Error('Candidate release failed its health check; application output was withheld to protect environment secrets');
      }
      await this.addReleaseEvent(releaseKey, partnerId, 'runtime', 'succeeded', 'Runtime healthy');

      const hmacSecret = aes256GcmDecrypt(
        node.agentHmacSecret,
        this.config.get<string>('ONBOARD_ENC_KEY', ''),
      );
      edgeAdapter = this.adapters.forNode({
        id: String(node._id ?? node.id),
        provider: node.provider,
        agentUrl: node.agentUrl,
        hmacSecret,
      });
      edgeRef = {
        instanceId: String(instance._id ?? instance.id),
        nodeId: String(node._id ?? node.id),
        provider: node.provider,
        externalId: instance.providerRef ?? instance.id,
      };
      if (typeof edgeAdapter.setInstanceRoutes !== 'function') {
        throw new Error('The configured node adapter does not support atomic site-route updates');
      }

      // Activate only this project's route. The instance may host several
      // projects (one shared free cluster per workspace), so a deploy must not
      // steal the `web`/bare-hostname route from another live project.
      const existingRouteIndex = originalRoutes.findIndex((route) => route.label === routeLabel);
      const nextRoutes: SiteRoute[] = existingRouteIndex >= 0
        ? originalRoutes.map((route, index) =>
            index === existingRouteIndex ? { ...route, originPort: candidatePort } : route,
          )
        : [
            ...originalRoutes,
            {
              label: routeLabel,
              originPort: candidatePort,
              customDomains: Array.isArray(release.customDomains) ? release.customDomains : [],
            },
          ];
      const edgePayload = (routes: SiteRoute[]) =>
        routes.map((route) => ({
          label: route.label,
          originPort: route.originPort,
          hosts: hostsForRoute(route, instance.hostname, node.ip, node.ipv6),
        }));

      activationAttempted = true;
      await edgeAdapter.setInstanceRoutes(edgeRef, edgePayload(nextRoutes));

      // Commit the production pointer only after the edge accepts the candidate.
      const committed = await InstanceModel.findOneAndUpdate(
        {
          _id: instance._id,
          ...releaseInstanceScope(partnerId),
          status: InstanceStatus.RUNNING,
          deletedAt: null,
          deplogramPendingReleaseId: releaseKey,
        },
        {
          $set: {
            deplogramActiveReleaseId: releaseKey,
            deplogramActiveReleasePort: candidatePort,
            routes: nextRoutes,
            webOriginPort: nextRoutes.find((route) => route.label === 'web')?.originPort
              ?? lockedInstance.webOriginPort
              ?? candidatePort,
            deplogramPendingReleaseId: null,
            updatedAt: new Date(),
          },
        },
        { new: true },
      ).lean();
      if (!committed) throw new Error('Production pointer changed during activation; restoring the previous edge route');

      await this.platformDns.syncInstance({
        id: edgeRef.instanceId, hostname: instance.hostname,
      }, nextRoutes.filter((route) => route.label === routeLabel), node.ip, node.ipv6);
      await this.releases.update(releaseKey, partnerId, {
        status: 'ACTIVE',
        activatedAt: new Date(),
        error: null,
      });

      // Notify Deplogram to sync platform DNS (custom domains) immediately
      // after activation instead of waiting for the next dashboard poll.
      try {
        const deplogramApiUrl = this.config.get<string>('DEPLOGRAM_API_URL');
        const internalKey = this.config.get<string>('INTERNAL_API_KEY');
        if (!isAccountRelease(partnerId) && deplogramApiUrl && internalKey) {
          await fetch(`${deplogramApiUrl}/v1/deployments/internal/${release.deploymentId}/sync-dns`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-internal-key': internalKey,
            },
            signal: AbortSignal.timeout(10_000),
          }).catch(() => {
            // DNS sync is best-effort; deployment is already live.
          });
        }
      } catch {
        // DNS sync is best-effort; deployment is already live.
      }
      if (previousReleaseId) {
        this.stopRuntimeTail(previousReleaseId);
        await this.releases.update(previousReleaseId, partnerId, {
          status: 'SUPERSEDED',
          supersededAt: new Date(),
        }).catch((metadataError) => {
          this.logger.warn(`Could not mark previous release ${previousReleaseId} as superseded: ${(metadataError as Error).message}`);
        });
      }
      if (previousReleaseId && previousReleasePort) {
        const previousPid = `/opt/nairacloud/deplogram/releases/${previousReleaseId}/app.pid`;
        await ssh.exec(
          `if [ -s ${this.shellQuote(previousPid)} ]; then kill "$(cat ${this.shellQuote(previousPid)})" 2>/dev/null || true; fi`,
          10_000,
          { enableGroqObserver: false },
        ).catch(() => undefined);
      }
      // Start streaming the running app's stdout/stderr. Keep this best-effort:
      // a failed tail must not turn a successful activation into a failure.
      try {
        await this.startRuntimeTail({
          instanceId: String(instance._id ?? instance.id),
          releaseId: releaseKey,
          partnerId,
          host: sshHost,
          port: sshPort,
          rootPassword,
          logPath,
          secrets: [
            ...Object.values(environment).filter((value): value is string => typeof value === 'string'),
            rootPassword,
          ],
        });
      } catch (tailError) {
        this.logger.warn(
          `Could not start runtime log tail for ${releaseKey}: ${tailError instanceof Error ? tailError.message : 'unknown error'}`,
        );
      }
      this.logger.log(`Deplogram release activated: deployment=${release.deploymentId} instance=${String(instance._id ?? instance.id)} port=${candidatePort}`);
    } catch (error) {
      // Compensating transaction: restore the old edge config before clearing
      // the lock. The old process is never stopped by a failed candidate.
      let safeToStopCandidate = !activationAttempted;
      let recoveryFailed = false;
      if (activationAttempted && edgeAdapter && edgeRef) {
        try {
          const oldPayload = previousRoutes.map((route: SiteRoute) => ({
            label: route.label,
            originPort: route.originPort,
            hosts: hostsForRoute(route, instance.hostname, node.ip, node.ipv6),
          }));
          await edgeAdapter.setInstanceRoutes(edgeRef, oldPayload);
          safeToStopCandidate = true;
          await InstanceModel.updateOne(
            { _id: instance._id, ...releaseInstanceScope(partnerId), $or: [{ deplogramPendingReleaseId: releaseKey }, { deplogramActiveReleaseId: releaseKey }] },
            {
              $set: {
                routes: previousRoutes,
                deplogramActiveReleaseId: instanceActiveBefore,
                deplogramActiveReleasePort: previousReleasePort ?? lockedInstance.deplogramActiveReleasePort ?? null,
                deplogramPendingReleaseId: null,
                updatedAt: new Date(),
              },
            },
          );
        } catch (recoveryError) {
          recoveryFailed = true;
          this.logger.error(`CRITICAL: release activation recovery failed for ${releaseKey}: ${(recoveryError as Error).message}`);
        }
      } else {
        await InstanceModel.updateOne(
          { _id: instance._id, ...releaseInstanceScope(partnerId), deplogramPendingReleaseId: releaseKey },
          { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
        );
      }
      if (ssh && safeToStopCandidate) {
        await ssh.exec(`if [ -f ${this.shellQuote(pidPath)} ]; then kill "$(cat ${this.shellQuote(pidPath)})" 2>/dev/null || true; fi`, 10_000, { enableGroqObserver: false }).catch(() => undefined);
      }
      const message = error instanceof Error ? error.message : String(error);
      if (!liveFailureNoted && liveLog && message) {
        liveLog.write(`Deployment failed: ${message}\n`);
        await liveLog.flush();
      }
      await this.releases.update(releaseKey, partnerId, {
        status: recoveryFailed
          ? 'RECOVERY_REQUIRED'
          : isFinalAttempt
            ? 'FAILED'
            : 'RETRYING',
        error: message.slice(0, 2000),
      });
      throw error;
      } finally {
        await liveLog?.close();
        ssh?.end();
      }
    }

    /** Acquire the lock without holding a worker slot while another release
     * builds. Stale-lock recovery retains the same ownership and route checks. */
    private async acquireInstanceLock(
      instance: any,
      partnerId: string,
      releaseKey: string,
    ): Promise<any> {
      const claim = () => InstanceModel.findOneAndUpdate(
        {
          _id: instance._id,
          ...releaseInstanceScope(partnerId),
          deletedAt: null,
          status: InstanceStatus.RUNNING,
          $or: [
            { deplogramPendingReleaseId: null },
            { deplogramPendingReleaseId: releaseKey },
          ],
        },
        { $set: { deplogramPendingReleaseId: releaseKey, updatedAt: new Date() } },
        { new: true },
      ).lean();
      const locked = await claim();
      if (locked) return locked;

      const current = await InstanceModel.findOne({
        _id: instance._id, ...releaseInstanceScope(partnerId), deletedAt: null, status: InstanceStatus.RUNNING,
      }).select({ deplogramPendingReleaseId: 1 }).lean() as any;
      if (!current) throw new Error('Target instance is no longer running or owned by this partner');
      const holder = current.deplogramPendingReleaseId ? String(current.deplogramPendingReleaseId) : null;
      if (holder && holder !== releaseKey && !(await this.pendingReleaseBlocksActivation(holder, partnerId))) {
        await InstanceModel.updateOne(
          { _id: instance._id, ...releaseInstanceScope(partnerId), deplogramPendingReleaseId: holder, deletedAt: null, status: InstanceStatus.RUNNING },
          { $set: { deplogramPendingReleaseId: null, updatedAt: new Date() } },
        );
        // Retry only once after safe stale-lock recovery; a racing claim is
        // handled by the same queue deferral.
        const recovered = await claim();
        if (recovered) return recovered;
      }
      throw new ReleaseLockBusyError();
    }

    private async addReleaseEvent(
      releaseId: string,
      partnerId: string,
      step: 'clone' | 'install' | 'build' | 'deploy' | 'runtime',
      state: 'running' | 'succeeded' | 'failed' | 'skipped',
      message: string,
    ): Promise<void> {
      await this.releases.pushEvent(releaseId, partnerId, {
        sequence: Date.now(),
        step,
        state,
        message,
        at: new Date(),
      });
    }

    /**
     * Re-attach runtime app-log tails after a worker restart. Without this, a
     * release that is already live would stop streaming until its next deploy.
     */
    private async rehydrateRuntimeTails(): Promise<void> {
      try {
        const releases = await this.releases.listActiveReleasesForLogs(50);
        for (const release of releases) {
          const instance = await InstanceModel.findOne({
            _id: release.instanceId,
            ...releaseInstanceScope(release.partnerId),
            deletedAt: null,
            status: InstanceStatus.RUNNING,
          }).lean() as any;
          if (!instance) continue;

          const node = instance.nodeId
            ? (await NodeModel.findOne({ _id: instance.nodeId }).lean() as any)
            : null;
          const host = node?.ip ?? instance.ip;
          const port = Number(instance.sshPort);
          const rootPassword = this.decryptRootPassword(instance);
          if (!host || !Number.isInteger(port) || !rootPassword) continue;

          let environment: Record<string, string> = {};
          try {
            if (release.envEnc) {
              environment = JSON.parse(aes256GcmDecrypt(
                release.envEnc,
                this.config.getOrThrow<string>('ONBOARD_ENC_KEY'),
              ));
            }
          } catch {
            // A failed environment read must not stop the tail.
          }

          await this.startRuntimeTail({
            instanceId: String(instance._id),
            releaseId: String(release._id),
            partnerId: release.partnerId,
            host,
            port,
            rootPassword,
            logPath: `/opt/nairacloud/deplogram/releases/${String(release._id)}/app.log`,
            secrets: [
              ...Object.values(environment).filter((value): value is string => typeof value === 'string'),
              rootPassword,
            ],
          });
        }
      } catch (error) {
        this.logger.warn(
          `Could not rehydrate runtime log tails: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }

    private stopRuntimeTail(instanceId: string): void {
      const tail = this.runtimeTails.get(instanceId);
      if (!tail) return;
      this.runtimeTails.delete(instanceId);
      tail.stop();
    }

    /**
     * Keep reading the live app's log and append it to the same ephemeral
     * release stream used for build output. One tail per instance; deploying a
     * new release stops the old one first.
     */
    private async startRuntimeTail(input: {
      instanceId: string;
      releaseId: string;
      partnerId: string;
      host: string;
      port: number;
      rootPassword: string;
      logPath: string;
      secrets: string[];
    }): Promise<void> {
      this.stopRuntimeTail(input.releaseId);

      const ssh = new SshSession();
      try {
        await ssh.connect({
          host: input.host,
          port: input.port,
          user: 'root',
          password: input.rootPassword,
          timeoutMs: 30_000,
        });
      } catch (error) {
        ssh.end();
        this.logger.warn(
          `Could not attach runtime log tail for ${input.releaseId}: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
        return;
      }

      const writer = this.createReleaseLiveLog(input.releaseId, input.partnerId, input.secrets);
      writer.step('runtime');
      // Backfill recent app output when the ephemeral stream was lost (for
      // example after a worker restart), but do not replay lines that are
      // already in Redis right after a deploy.
      const existing = await this.releases.readLiveLogs(input.releaseId, 0, 1);
      const tailCount = existing.length > 0 ? 0 : 200;
      let stopped = false;
      // Refresh the Redis TTL while the app is idle so the stream remains
      // readable for as long as the process is live.
      const heartbeat = setInterval(() => {
        void this.releases.touchLiveLog(input.releaseId);
      }, RUNTIME_TAIL_HEARTBEAT_MS);
      heartbeat.unref?.();

      const tail: RuntimeTail = {
        stop: () => {
          if (stopped) return;
          stopped = true;
          clearInterval(heartbeat);
          void writer.flush();
          ssh.end();
        },
      };
      this.runtimeTails.set(input.releaseId, tail);

      void ssh.exec(
        `tail -n ${tailCount} -F ${this.shellQuote(input.logPath)}`,
        RUNTIME_TAIL_TIMEOUT_MS,
        {
          enableGroqObserver: false,
          onLive: (event) => {
            if (event.kind === 'chunk') writer.write(event.text);
          },
        },
      ).catch(() => undefined).finally(async () => {
        clearInterval(heartbeat);
        if (stopped) return;
        stopped = true;
        if (this.runtimeTails.get(input.releaseId) === tail) {
          this.runtimeTails.delete(input.releaseId);
        }
        await writer.flush();
        ssh.end();
      });
    }

    /**
     * Streams the commands we run and their raw output into the ephemeral
     * (Redis-only) release log. Lines are redacted against the release's
     * environment values before leaving the worker.
     */
    private createReleaseLiveLog(
      releaseId: string,
      partnerId: string,
      secrets: string[],
    ): ReleaseLiveLogWriter {
      let currentStep: 'clone' | 'install' | 'build' | 'deploy' | 'runtime' = 'clone';
      let buffer = '';
      let chain: Promise<void> = Promise.resolve();
      let closed = false;

      const redact = (text: string): string => {
        let out = text;
        for (const secret of secrets) {
          if (typeof secret === 'string' && secret.length >= 4) {
            out = out.split(secret).join('***');
          }
        }
        return out;
      };

      const enqueue = (text: string, stream: 'stdout' | 'stderr' = 'stdout'): void => {
        // Capture the step now: appends are serialized, so without this an
        // output line could be attributed to a step that starts before it is
        // actually written to Redis.
        const step = currentStep;
        chain = chain
          .then(() => this.releases.appendLiveLog(releaseId, partnerId, { step, stream, text }))
          .catch(() => undefined);
      };

      const emitLine = (line: string): void => {
        const clean = line.replace(/\x1b\[[0-9;]*m/g, '').trimEnd();
        if (clean.trim().length === 0) return;
        // `tail -F` writes its own bookkeeping to stderr when the file is
        // rotated/truncated; that is not application output.
        if (/^tail: .*(file truncated|has been replaced|cannot open)/.test(clean)) return;
        enqueue(clean.slice(0, 4_000));
      };

      const write = (text: string): void => {
        buffer += redact(text).replace(/\r/g, '');
        const parts = buffer.split('\n');
        buffer = parts.pop() ?? '';
        for (const part of parts) emitLine(part);
        // A progress bar or long line with no newline must not grow unbounded.
        if (buffer.length > 4_000) {
          emitLine(buffer);
          buffer = '';
        }
      };

      return {
        step: (step) => {
          currentStep = step;
        },
        command: (command) => emitLine(`$ ${redact(command)}`),
        write,
        flush: async () => {
          if (buffer.trim().length > 0) emitLine(buffer);
          buffer = '';
          await chain;
        },
        close: async () => {
          if (closed) return;
          closed = true;
          if (buffer.trim().length > 0) emitLine(buffer);
          buffer = '';
          await chain;
          await this.releases.closeLiveLog(releaseId);
        },
      };
    }

    private candidatePort(seed: string): number {
    let hash = 2166136261;
    for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return 31000 + (hash >>> 0) % 12000;
  }

  private shellQuote(value: string): string {
    return `'${value.replace(/'/g, "'\\''")}'`;
  }

  private async getBuild(buildId: string): Promise<any> {
    return BuildJobModel.findById(buildId)
      .lean()
      .then((b) => b ?? null);
  }

  private async provisionOrRebuildBuildInstance(build: any, planId: string, existing: any): Promise<string> {
    if (existing?.providerRef) {
      return this.rebuildInstance(String(existing._id), build.partnerId, planId, build.image || 'ubuntu-22.04');
    }
    if (existing) {
      const target = String(existing._id);
      await this.provisioning.provision(target);
      return target;
    }
    const instance = await InstanceModel.create({
      userId: build.partnerId,
      organizationId: build.partnerId,
      partnerId: build.partnerId,
      planId: planId,
      deploymentId: build.deploymentId,
      branch: build.branch,
      ref: build.ref,
      partnerBuild: true,
      hostname: build.deploymentId
        ? `deploy-${build.deploymentId.slice(0, 12)}`
        : `deploy-${build._id.slice(0, 12)}`,
      image: build.image || 'ubuntu-22.04',
      authMethod: 'password',
      status: InstanceStatus.CREATING,
    });
    const instanceId = String(instance._id);
    await this.updateBuild(String(build._id), { instanceId });
    await this.provisioning.provision(instanceId);
    return instanceId;
  }

  private async rebuildInstance(
    instanceId: string,
    partnerId: string,
    planId: string,
    image: string,
  ): Promise<string> {
    const target = await InstanceModel.updateOne(
      { _id: instanceId, partnerId, deletedAt: null },
      { $set: { planId, image, status: InstanceStatus.CREATING, updatedAt: new Date() } },
    );
    if (target.matchedCount !== 1) throw new Error('Build target not found for this partner');
    await this.provisioning.rebuild(instanceId, image);
    return instanceId;
  }

  private async waitForInstanceReady(instanceId: string, partnerId: string): Promise<any> {
    const start = Date.now();
    while (Date.now() - start < INSTANCE_READY_TIMEOUT_MS) {
      const inst = (await InstanceModel.findOne({
        _id: instanceId,
        partnerId,
        deletedAt: null,
      }).lean()) as any;
      if (inst && inst.status === InstanceStatus.RUNNING) {
        return inst;
      }
      await new Promise((r) => setTimeout(r, INSTANCE_READY_POLL_MS));
    }
    return null;
  }

  private async executeBuild(build: any, instance: any): Promise<void> {
    const rootPassword = this.decryptRootPassword(instance);
    if (!rootPassword) {
      await this.failBuild(build.id, 'Could not decrypt root password for instance');
      return;
    }

    const stream = await this.logs.createStream({
      partnerId: build.partnerId,
      deploymentId: build.deploymentId,
      title: `Build ${build.deploymentId || build._id} (${build.branch || 'main'})`,
    });
    build.logStreamId = stream.streamId;

    const buildCommand = build.command || 'npm ci && npm run build';
    this.logger.log(`build command for build=${build.id}: ${buildCommand}`);

    const node = instance.nodeId ? await NodeModel.findById(instance.nodeId).lean<{ ip?: string; sshPort?: number } | null>() : null;
    if (instance.nodeId && !node) {
      await this.failBuild(build.id, 'The cluster guest node is unavailable');
      return;
    }
    const ssh = new SshSession();
    await ssh.connect({
      ...guestSshEndpoint(instance, node),
      user: 'root',
      password: rootPassword,
      timeoutMs: BUILD_TIMEOUT_MS,
    });

    const stdoutChunks: string[] = [];
    let flushTimer: NodeJS.Timeout | null = null;

    const flush = async () => {
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = null;
      const text = stdoutChunks.join('');
      if (text) {
        stdoutChunks.length = 0;
        await this.logs.appendChunk(stream.streamId, text);
      }
    };

    const buildExecution = ssh.exec(buildCommand, BUILD_TIMEOUT_MS, {
      onLive: (event: SshLiveEvent) => {
        if (event.kind === 'chunk') {
          stdoutChunks.push(event.text);
          if (flushTimer) clearTimeout(flushTimer);
          flushTimer = setTimeout(flush, 1500);
        }
      },
    });

    await this.updateBuild(build.id, { status: 'RUNNING', startedAt: new Date() });

    // Mark the instance RUNNING so it is visible/hosted; the build output
    // arrives live through the SSE stream.
    await InstanceModel.updateOne(
      { _id: instance._id, deletedAt: null },
      { $set: { status: InstanceStatus.RUNNING, updatedAt: new Date() } },
    );

    let success = false;
    let exitCode = 0;
    let error: string | null = null;

    try {
      const result = await buildExecution;
      stdoutChunks.push(result.out);
      await flush();
      exitCode = result.code;
      success = exitCode === 0;
    } catch (err) {
      error = (err as Error).message;
      success = false;
    }

    if (success) {
      try {
        const charge = await this.billing.createDeploymentCharge({
          partnerId: build.partnerId,
          instanceId: instance._id,
          deploymentId: build.deploymentId,
          planName: build.plan.name,
          cpu: build.plan.cpu,
          ramMb: build.plan.ramMb,
          storageGb: build.plan.storageGb,
          priceNgn: build.plan.priceNgn,
          partnerEmail: build.partnerEmail,
          partnerName: build.partnerName,
        });
        this.logger.log(`charge ${charge.id} for build=${build.id}`);
      } catch (err) {
        this.logger.warn(`partner charge failed for build=${build.id}: ${(err as Error).message}`);
      }
      await this.updateBuild(build.id, {
        status: 'SUCCESS',
        exitCode: 0,
        completedAt: new Date(),
        stdout: stdoutChunks.join(''),
      });
    } else {
      await InstanceModel.updateOne(
        { _id: instance._id, deletedAt: null },
        { $set: { status: InstanceStatus.ERROR, errorMessage: error, updatedAt: new Date() } },
      );
      await this.updateBuild(build.id, {
        status: 'FAILED',
        exitCode,
        error,
        completedAt: new Date(),
        stdout: stdoutChunks.join(''),
      });
    }
  }

  private decryptRootPassword(instance: any): string | null {
    if (!instance.rootPasswordEnc) {
      return null;
    }
    try {
      return aes256GcmDecrypt(instance.rootPasswordEnc, process.env.ONBOARD_ENC_KEY || '');
    } catch {
      return null;
    }
  }

  private async failBuild(buildId: string, error: string): Promise<void> {
    await this.updateBuild(buildId, { status: 'FAILED', error, completedAt: new Date() });
  }

  private async updateBuild(buildId: string, updates: Partial<any>): Promise<void> {
    await BuildJobModel.updateOne(
      { _id: buildId },
      { $set: { updatedAt: new Date(), ...updates } },
    );
  }
}
