import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawnSync } from 'child_process';
import { AppError, aes256GcmDecrypt, JOBS, randomToken } from '@nairacloud/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  AppModel,
  InstanceModel,
  InstanceStatus,
  NodeModel,
  PaymentModel,
  PaymentStatus,
  PlanModel,
  SshKeyModel,
  SubscriptionModel,
  UserModel,
  WaitlistEntryModel,
} from '@nairacloud/mongoose';
import { AdapterRegistry, type InstanceSpec, type ProviderInstanceRef } from '@nairacloud/provider-adapter';
import {
  installMarketplaceAppInGuest,
  isMarketplaceAppImage,
} from './marketplace-app-install';
import { NotificationsService } from '../notifications/notifications.service';
import { PlatformDnsService } from '../platform-dns/platform-dns.service';
import { RealtimePublisher } from '../realtime/realtime.publisher';
import { SchedulerService } from '../scheduler/scheduler.service';
import { hostsForRoute, normalizeRoutes } from '../instances/site-routes';

/** Marketplace app containers run Docker-based apps; deny direct SSH access.
 * SSH is only granted when the user rebuilds back to an empty OS image. */
function sshEnabledFor(image: string): boolean {
  return !isMarketplaceAppImage(String(image));
}

@Injectable()
export class ProvisioningService {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(
    private readonly scheduler: SchedulerService,
    private readonly adapters: AdapterRegistry,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimePublisher,
    private readonly config: ConfigService,
    private readonly platformDns: PlatformDnsService,
    @InjectQueue('provisioning') private readonly provisioningQueue: Queue,
  ) {}

  async provision(instanceId: string): Promise<void> {
    const instance = await InstanceModel.findOne({ _id: instanceId });
    if (!instance) throw new AppError('NOT_FOUND', 'Instance not found', 404);
    const [plan, sshKey, user] = await Promise.all([
      PlanModel.findOne({ _id: instance.planId }),
      SshKeyModel.findOne({ _id: instance.sshKeyId }),
      UserModel.findOne({ _id: instance.userId }),
    ]);
    if (!plan) throw new AppError('NOT_FOUND', 'Plan not found', 404);

    if (plan.priceNgn > 0 && !instance.partnerBuild) {
      const paid = await PaymentModel.findOne({
        instanceId,
        status: PaymentStatus.SUCCESS,
      });
      if (!paid) {
        throw new AppError('PAYMENT_REQUIRED', 'Payment has not succeeded', 402);
      }
    }

    await this.progress(instance.id, instance.userId, 'scheduling');
    const ask = {
      cpu: plan.cpu,
      ramMb: plan.ramMb,
      storageGb: plan.storageGb,
    };
    const selected = await this.scheduler.selectNode(ask, {
      userId: instance.userId,
      image: instance.image,
      capSet: (plan as { capSet?: string }).capSet ?? 'minimal',
    });
    if (!selected.ok) {
      await InstanceModel.updateOne(
        { _id: instance.id },
        { $set: { status: InstanceStatus.WAITLISTED } },
      );
      const existing = await WaitlistEntryModel.findOne({ instanceId: instance.id });
      await WaitlistEntryModel.findOneAndUpdate(
        { instanceId: instance.id },
        {
          $set: { status: 'waiting' },
          $setOnInsert: {
            userId: instance.userId,
            instanceId: instance.id,
            planId: instance.planId,
          },
        },
        { upsert: true, new: true },
      );
      await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.WAITLISTED);
      // Resources are not ready: confirm the order so the customer knows it has
      // been received and will be provisioned shortly. Only on the first
      // placement, to avoid duplicate mail if the job retries and re-waitlists.
      if (!existing) {
        await this.notifications.orderPlaced({
          userId: instance.userId,
          hostname: instance.hostname,
          planName: plan.name,
        });
        // Explain why it's taking time and that we'll email when a slot opens.
        // The cause is operator-visible only: node occupancy, allowlists and
        // free capacity are infrastructure details the customer never sees.
        await this.notifications.clusterFull({
          userId: instance.userId,
          hostname: instance.hostname,
          planName: plan.name,
          reason: selected.reason,
        });
      }
      this.logger.warn(
        `instance ${instance.id} waitlisted reason=${selected.reason} — ${selected.detail}`,
      );
      return;
    }

    await this.progress(instance.id, instance.userId, 'reserving-capacity');
    const reserved = await this.scheduler.reserveCapacity(selected.node.id, ask);
    if (!reserved) {
      throw new AppError('NO_CAPACITY', 'Lost reservation race; retry', 409);
    }

    try {
      await InstanceModel.updateOne(
        { _id: instance.id },
        { $set: { nodeId: selected.node.id, status: InstanceStatus.BOOTING } },
      );
      await this.progress(instance.id, instance.userId, 'creating-runtime');

      const adapter = this.adapterFor(selected.node as any);
      let rootPassword: string | undefined;
      if (instance.authMethod === 'password' && instance.rootPasswordEnc) {
        const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
        if (encKey) {
          try {
            rootPassword = aes256GcmDecrypt(instance.rootPasswordEnc, encKey);
          } catch (err) {
            this.logger.error(`Could not decrypt root password for ${instance.id}: ${err}`);
          }
        }
      }
      const ref = await adapter.createInstance({
        instanceId: instance.id,
        hostname: instance.hostname,
        image: instance.image,
        cpu: plan.cpu,
        ramMb: plan.ramMb,
        storageGb: plan.storageGb,
        // Marketplace app containers run Docker-based apps; deny direct SSH
        // access. SSH is only granted when the user rebuilds back to an empty
        // OS image.
        sshPublicKey: sshEnabledFor(instance.image) && instance.authMethod !== 'password'
          ? (sshKey?.publicKey ?? '')
          : '',
        rootPassword: sshEnabledFor(instance.image) ? rootPassword : undefined,
        nodeId: selected.node.id,
        // Surface the host node's public IPv4 and friendly name in the
        // instance MOTD so users see their real cluster address instead of
        // the container's docker0 address (172.17.x.x).
        nodePublicIp: (selected.node as any).ip ?? undefined,
        nodeName: (selected.node as any).name ?? undefined,
        // Pass the plan's capability profile (minimal/docker/full) so the
        // node agent grants --privileged only for dedicated plans.
        capSet: (plan as any).capSet ?? undefined,
        // Pass explicit port mappings from the plan for services-only
        // deployments (e.g. hosting API backends on ports 80, 443, 3000).
        portMappings: (plan as any).portMappings ?? undefined,
      });

      await InstanceModel.updateOne(
        { _id: instance.id },
        {
          $set: {
            status: InstanceStatus.RUNNING,
            ip: ref.ip ?? undefined,
            sshPort: ref.sshPort ?? undefined,
            providerRef: ref.externalId,
            portMappings: ref.portMappings ?? [],
          },
        },
      );
      await this.pushSiteRoutes(instance as any, selected.node as any, adapter, ref.externalId);

      // Link customer-supplied secrets/dependency values (and any managed
      // services we host) into the guest so the app can read them at runtime.
      try {
        await this.progress(instance.id, instance.userId, 'injecting-env');
        const fullNode = await this.NodeById(selected.node.id);
        const envMap: Record<string, string> = {};
        const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
        if (encKey && (instance as any).envEnc) {
          for (const [k, v] of Object.entries((instance as any).envEnc as Record<string, string>)) {
            try {
              envMap[k] = aes256GcmDecrypt(v, encKey);
            } catch (e) {
              this.logger.warn(`could not decrypt ${k} for ${instance.id}`);
            }
          }
        }
        const managed = ((instance as any).managedServices ?? []) as string[];
        for (const dep of managed) {
          if (dep === 'postgres' && !envMap.DATABASE_URL) {
            const dbName = `nc_${String(instance.id).slice(-8)}`;
            const dbUser = 'nc';
            const dbPass = randomToken(8);
            const run = `docker run -d --name nc-${instance.id}-postgres -e POSTGRES_USER=${dbUser} -e POSTGRES_PASSWORD=${dbPass} -e POSTGRES_DB=${dbName} -p 5432:5432 --restart unless-stopped postgres:16`;
            await this.execOnNode(fullNode, run);
            envMap.DATABASE_URL = `postgres://${dbUser}:${dbPass}@127.0.0.1:5432/${dbName}`;
          }
          if (dep === 'redis' && !envMap.REDIS_URL) {
            const rp = randomToken(8);
            await this.execOnNode(fullNode, `docker run -d --name nc-${instance.id}-redis -p 6379:6379 --restart unless-stopped redis:7 redis-server --requirepass ${rp}`);
            envMap.REDIS_URL = `redis://:${rp}@127.0.0.1:6379`;
          }
          if (dep === 'mysql' && !envMap.DATABASE_URL) {
            const dbName = `nc_${String(instance.id).slice(-8)}`;
            const dbPass = randomToken(8);
            await this.execOnNode(fullNode, `docker run -d --name nc-${instance.id}-mysql -e MYSQL_ROOT_PASSWORD=${dbPass} -e MYSQL_DATABASE=${dbName} -p 3306:3306 --restart unless-stopped mysql:8`);
            envMap.DATABASE_URL = `mysql://root:${dbPass}@127.0.0.1:3306/${dbName}`;
          }
        }
        if (Object.keys(envMap).length) {
          const lines = Object.entries(envMap)
            .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
            .join('\n');
          const envPath = `/opt/nairacloud/instances/${instance.id}.env`;
          const script = `mkdir -p /opt/nairacloud/instances && cat > ${envPath} <<'NC_ENV_EOF'\n${lines}\nNC_ENV_EOF\nchmod 600 ${envPath}`;
          await this.execOnNode(fullNode, script);
          (instance as any)._envFilePath = envPath;
        }
      } catch (err) {
        this.logger.warn(
          `env injection ${instance.id}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      // Apps install into the cluster: keep main site on web/:80 and put the
      // app on its short-id route `{installId}-{hostname}.nairacloud.xyz`.
      if (isMarketplaceAppImage(String(instance.image))) {
        try {
          await this.progress(instance.id, instance.userId, 'installing-app');
          const fullNode = await this.NodeById(selected.node.id);
          const envPath = `/opt/nairacloud/instances/${instance.id}.env`;

          // Write the env file inside the guest so the app can read it at
          // runtime. The host path (/opt/nairacloud/instances/*) is not
          // visible from within the guest container.
          const envMap: Record<string, string> = {};
          const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
          if (encKey && (instance as any).envEnc) {
            for (const [k, v] of Object.entries((instance as any).envEnc as Record<string, string>)) {
              try {
                envMap[k] = aes256GcmDecrypt(v, encKey);
              } catch (e) {
                this.logger.warn(`could not decrypt ${k} for ${instance.id}`);
              }
            }
          }
          if (Object.keys(envMap).length) {
            const lines = Object.entries(envMap)
              .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
              .join('\n');
            await this.execInGuest(fullNode, instance.id,
              `mkdir -p /opt/nairacloud/instances && cat > ${envPath} <<'NC_ENV_EOF'\n${lines}\nNC_ENV_EOF\nchmod 600 ${envPath}`);
          }

          const originPort = await installMarketplaceAppInGuest({
            image: String(instance.image),
            exec: async (script) => {
              await this.execOnNode(fullNode, script);
            },
            envFile: envPath,
          });
          if (originPort) {
            const existing = instance as {
              installedApp?: {
                installId?: string;
                routeLabel?: string;
                slug?: string;
                name?: string;
              } | null;
              routes?: Array<{ label: string; originPort: number; customDomains?: string[] }>;
            };
            const installId =
              existing.installedApp?.installId ||
              existing.installedApp?.routeLabel ||
              String(instance.image).slice(0, 4);
            const routeLabel = existing.installedApp?.routeLabel || installId;
            const routes = [
              { label: 'web', originPort: 80, customDomains: [] as string[] },
              { label: routeLabel, originPort, customDomains: [] as string[] },
            ];
            await InstanceModel.updateOne(
              { _id: instance.id },
              {
                $set: {
                  webOriginPort: 80,
                  routes,
                  installedApp: {
                    slug: existing.installedApp?.slug || String(instance.image),
                    name: existing.installedApp?.name || String(instance.image),
                    installId,
                    routeLabel,
                    originPort,
                    installedAt: new Date(),
                  },
                },
              },
            );
            const refreshed = await InstanceModel.findById(instance.id);
            await this.pushSiteRoutes(
              refreshed as any,
              selected.node as any,
              adapter,
              ref.externalId,
            );
          }
        } catch (err) {
          this.logger.warn(
            `marketplace install ${instance.id} image=${instance.image}: ${err instanceof Error ? err.message : String(err)}`,
          );
          throw err;
        }
      }

      await WaitlistEntryModel.updateMany(
        { instanceId: instance.id },
        { $set: { status: 'fulfilled', fulfilledAt: new Date() } },
      );
      await this.progress(instance.id, instance.userId, 'running');
      if (user) await this.notifications.instanceStatus(instance.id);
    } catch (err) {
      this.logger.error(err);
      await this.scheduler.releaseCapacity(selected.node.id, ask);
      await InstanceModel.updateOne(
        { _id: instance.id },
        {
          $set: {
            status: InstanceStatus.ERROR,
            errorMessage: err instanceof Error ? err.message : String(err),
          },
        },
      );
      await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.ERROR);
      throw err;
    }
  }

  /**
   * Re-attempt provisioning for every waitlisted instance. Runs on a short
   * timer; each instance is attempted independently so one failure does not
   * block the rest.
   */
  async sweepWaitlist(): Promise<void> {
    const waitlisted = await InstanceModel.find({
      status: InstanceStatus.WAITLISTED,
      deletedAt: null,
    });
    if (waitlisted.length === 0) return;
    let fulfilled = 0;
    for (const instance of waitlisted) {
      try {
        await this.provision(instance.id);
        // provision() flips WAITLISTED → RUNNING (or back to WAITLISTED).
        const after = await InstanceModel.findById(instance.id).select('status');
        if (after?.status === InstanceStatus.RUNNING) fulfilled++;
      } catch (err) {
        this.logger.warn(
          `waitlist sweep: ${instance.id} failed: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    if (fulfilled) this.logger.log(`waitlist sweep: ${fulfilled} instance(s) provisioned`);
  }

  /**
   * Safety net: an instance can sit in CREATING forever if its provisioning
   * job was lost (worker restart, queue purge, duplicate-add race). Re-queue
   * any that have been stuck past the grace window. Paid instances are only
   * re-queued when their payment is confirmed, so we never provision an
   * unpaid order.
   */
  async sweepCreating(graceMs: number = 2 * 60 * 1000): Promise<void> {
    const cutoff = new Date(Date.now() - graceMs);
    const stuck = await InstanceModel.find({
      status: InstanceStatus.CREATING,
      deletedAt: null,
      createdAt: { $lt: cutoff },
    });
    if (stuck.length === 0) return;
    this.logger.log(`creating-sweep: ${stuck.length} stuck instance(s) — re-queuing`);
    for (const instance of stuck) {
      try {
        // Only re-queue paid (or free) instances. A paid instance whose
        // payment never succeeded must not be provisioned.
        if (instance.partnerBuild) {
          await this.provisioningQueue.add(
            JOBS.PROVISION_INSTANCE,
            { instanceId: instance.id },
            { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
          );
          continue;
        }
        const plan = await PlanModel.findOne({ _id: instance.planId });
        if (plan && plan.priceNgn === 0) {
          await this.provisioningQueue.add(
            JOBS.PROVISION_INSTANCE,
            { instanceId: instance.id },
            { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
          );
          continue;
        }
        const paid = await PaymentModel.findOne({
          instanceId: instance.id,
          status: PaymentStatus.SUCCESS,
        });
        if (paid) {
          await this.provisioningQueue.add(
            JOBS.PROVISION_INSTANCE,
            { instanceId: instance.id },
            { attempts: 3, backoff: { type: 'exponential', delay: 5000 } },
          );
        }
      } catch (err) {
        this.logger.warn(
          `creating-sweep: ${instance.id} failed: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
  }

  /**
   * Finalizer for instances that never completed deletion (worker crash mid-
   * delete, queue purge). Marks them DELETED and releases capacity so the
   * node can accept new placements. DNS + subscription cleanup are idempotent
   * and best-effort, so a hard mark is safe even when the runtime is gone.
   */
  async sweepDeleting(graceMs: number = 15 * 60 * 1000): Promise<void> {
    const cutoff = new Date(Date.now() - graceMs);
    const stuck = await InstanceModel.find({
      status: InstanceStatus.DELETING,
      createdAt: { $lt: cutoff },
    });
    if (stuck.length === 0) return;
    this.logger.log(`deleting-sweep: ${stuck.length} stuck instance(s) — hard-deleting`);
    for (const instance of stuck) {
      try {
        const node = instance.nodeId ? await this.NodeById(instance.nodeId) : null;
        const plan = await PlanModel.findOne({ _id: instance.planId });
        if (node && plan) {
          await this.scheduler.releaseCapacity(node.id, {
            cpu: plan.cpu,
            ramMb: plan.ramMb,
            storageGb: plan.storageGb,
          });
        }
        await InstanceModel.updateOne(
          { _id: instance.id },
          { $set: { status: InstanceStatus.DELETED, deletedAt: new Date() } },
        );
        await SubscriptionModel.updateMany(
          { instanceId: instance.id, status: { $ne: 'CANCELLED' } },
          { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
        );
      } catch (err) {
        this.logger.warn(
          `deleting-sweep: ${instance.id} failed: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
  }

  async destroy(instanceId: string): Promise<void> {
    const instance = await InstanceModel.findOne({ _id: instanceId });
    if (!instance) return;
    const node = instance.nodeId ? await this.NodeById(instance.nodeId) : null;
    const plan = await PlanModel.findOne({ _id: instance.planId });
    if (node && instance.providerRef) {
      try {
        const adapter = this.adapterFor(node as any);
        await adapter.deleteInstance({
          instanceId: instance.id,
          nodeId: node.id,
          provider: node.provider,
          externalId: instance.providerRef,
        });
      } catch (err) {
        this.logger.warn(`deleteInstance failed: ${err}`);
      }
    }
    if (node && plan) {
      // Capacity is released even when providerRef is missing: allocation was
      // reserved when the instance booted, so it must be returned regardless
      // of whether the external runtime still exists.
      await this.scheduler.releaseCapacity(node.id, {
        cpu: plan.cpu,
        ramMb: plan.ramMb,
        storageGb: plan.storageGb,
      });
    }
    // DNS cleanup is best-effort but must run even when the adapter delete
    // failed — otherwise a deleted instance leaks A/AAAA records forever.
    if (node) {
      try {
        await this.platformDns.syncInstance(
          { id: instance.id, hostname: instance.hostname },
          [],
          node.ip,
          node.ipv6,
          normalizeRoutes(instance.routes ?? [], {
            webOriginPort: instance.webOriginPort,
            customDomains: instance.customDomains,
          }),
        );
      } catch (err) {
        this.logger.warn(`DNS cleanup failed for ${instance.id}: ${err}`);
      }
    }
    await InstanceModel.updateOne(
      { _id: instance.id },
      { $set: { status: InstanceStatus.DELETED, deletedAt: new Date() } },
    );
    await SubscriptionModel.updateMany(
      { instanceId: instance.id, status: { $ne: 'CANCELLED' } },
      { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
    );
    await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.DELETED);
  }

  async rebuild(
    instanceId: string,
    image: string,
    authMethod?: 'ssh-key' | 'password',
    rootPassword?: string,
    sshKeyId?: string,
    env?: Record<string, string>,
    managedServices?: string[],
  ): Promise<void> {
    const instance = await InstanceModel.findOne({ _id: instanceId });
    const node = instance?.nodeId ? await this.NodeById(instance.nodeId) : null;
    if (!instance || !node || !instance.providerRef) {
      throw new AppError('NOT_PROVISIONED', 'Instance is not provisioned', 409);
    }
    const plan = await PlanModel.findOne({ _id: instance.planId });
    if (!plan) {
      throw new AppError('PLAN_MISSING', 'Cannot rebuild: the instance plan no longer exists', 409);
    }
    const adapter = this.adapterFor(node as any);

    // Wipe the existing instance before rebuilding so the new image starts
    // clean: remove managed service containers (postgres/redis/mysql) that
    // would otherwise conflict on the same host ports, and clear any leftover
    // marketplace app containers. The guest container itself is removed by
    // the adapter's createInstance (docker rm -f).
    await this.wipeInstanceOnNode(node as any, instance.id);

    // Use the rebuild-time auth choice when provided, falling back to the
    // persisted instance values (the instances service updates the DB before
    // queuing this job, so both paths converge).
    const effectiveAuthMethod = authMethod ?? instance.authMethod;
    const effectiveSshKeyId = sshKeyId ?? instance.sshKeyId;

    let sshKey;
    if (effectiveAuthMethod === 'ssh-key' && effectiveSshKeyId) {
      sshKey = await SshKeyModel.findOne({ _id: effectiveSshKeyId });
    }
    let rootPasswordDecrypted: string | undefined;
    if (effectiveAuthMethod === 'password') {
      // Use the rebuild-time password if provided, otherwise decrypt the
      // persisted one. Never leave a password-auth instance without a password.
      if (rootPassword) {
        rootPasswordDecrypted = rootPassword;
      } else if (instance.rootPasswordEnc) {
        const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
        if (encKey) {
          try {
            rootPasswordDecrypted = aes256GcmDecrypt(instance.rootPasswordEnc, encKey);
          } catch (err) {
            this.logger.error(`Could not decrypt root password for ${instance.id}: ${err}`);
          }
        }
      }
    }

    const portMappings = (instance.portMappings ?? []).map(
      (pm: { hostPort: number; containerPort: number }) => ({
        hostPort: pm.hostPort,
        containerPort: pm.containerPort,
      }),
    );
    const capSet = (plan as { capSet?: InstanceSpec['capSet'] } | null)?.capSet;
    const nodePublicIp = (node as { ip?: string }).ip;
    const nodeName = (node as { name?: string }).name;

    const sshEnabled = !isMarketplaceAppImage(String(image));
    const spec: InstanceSpec = {
      instanceId: instance.id,
      hostname: instance.hostname,
      image,
      cpu: plan.cpu,
      ramMb: plan.ramMb,
      storageGb: plan.storageGb,
      // Marketplace app containers run Docker-based apps; deny direct SSH
      // access. SSH is only granted when the user rebuilds back to an empty
      // OS image.
      sshPublicKey: sshEnabled && effectiveAuthMethod !== 'password'
        ? (sshKey?.publicKey ?? '')
        : '',
      nodeId: node.id,
      ...(sshEnabled && rootPasswordDecrypted !== undefined ? { rootPassword: rootPasswordDecrypted } : {}),
      ...(capSet ? { capSet } : {}),
      ...(nodePublicIp ? { nodePublicIp } : {}),
      ...(nodeName ? { nodeName } : {}),
      ...(portMappings.length ? { portMappings } : {}),
    };
    let ref: ProviderInstanceRef;
    try {
      ref = await adapter.createInstance(spec);
    } catch (err) {
      await InstanceModel.updateOne(
        { _id: instance.id },
        { $set: { status: InstanceStatus.ERROR, errorMessage: err instanceof Error ? err.message : String(err) } },
      );
      throw err;
    }
    await InstanceModel.updateOne(
      { _id: instance.id },
      {
        $set: {
          status: InstanceStatus.RUNNING,
          image,
          providerRef: ref.externalId || instance.providerRef,
          ip: ref.ip ?? instance.ip,
          sshPort: ref.sshPort ?? instance.sshPort,
          portMappings: ref.portMappings ?? instance.portMappings ?? [],
        },
      },
    );
    await this.pushSiteRoutes(instance as any, node as any, adapter, ref.externalId || instance.providerRef);

    try {
      const fullNode = node as any;
      const envMap: Record<string, string> = {};
      const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
      if (encKey && (instance as any).envEnc) {
        for (const [k, v] of Object.entries((instance as any).envEnc as Record<string, string>)) {
          try { envMap[k] = aes256GcmDecrypt(v, encKey); } catch {}
        }
      }
      const managed = ((instance as any).managedServices ?? []) as string[];
      for (const dep of managed) {
        if (dep === 'postgres' && !envMap.DATABASE_URL) {
          const dbName = `nc_${String(instance.id).slice(-8)}`;
          const dbUser = 'nc';
          const dbPass = randomToken(8);
          await this.execOnNode(fullNode, `docker run -d --name nc-${instance.id}-postgres -e POSTGRES_USER=${dbUser} -e POSTGRES_PASSWORD=${dbPass} -e POSTGRES_DB=${dbName} -p 5432:5432 --restart unless-stopped postgres:16`);
          envMap.DATABASE_URL = `postgres://${dbUser}:${dbPass}@127.0.0.1:5432/${dbName}`;
        }
        if (dep === 'redis' && !envMap.REDIS_URL) {
          const rp = randomToken(8);
          await this.execOnNode(fullNode, `docker run -d --name nc-${instance.id}-redis -p 6379:6379 --restart unless-stopped redis:7 redis-server --requirepass ${rp}`);
          envMap.REDIS_URL = `redis://:${rp}@127.0.0.1:6379`;
        }
        if (dep === 'mysql' && !envMap.DATABASE_URL) {
          const dbName = `nc_${String(instance.id).slice(-8)}`;
          const dbPass = randomToken(8);
          await this.execOnNode(fullNode, `docker run -d --name nc-${instance.id}-mysql -e MYSQL_ROOT_PASSWORD=${dbPass} -e MYSQL_DATABASE=${dbName} -p 3306:3306 --restart unless-stopped mysql:8`);
          envMap.DATABASE_URL = `mysql://root:${dbPass}@127.0.0.1:3306/${dbName}`;
        }
      }
      const envPath = `/opt/nairacloud/instances/${instanceId}.env`;
      if (Object.keys(envMap).length) {
        const lines = Object.entries(envMap).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join('\n');
        const encoded = Buffer.from(lines + '\n').toString('base64');
        const writeEnv = `mkdir -p /opt/nairacloud/instances && echo '${encoded}' | base64 -d > ${envPath} && chmod 600 ${envPath}`;
        await this.execOnNode(fullNode, writeEnv);
        // Also write the env file inside the guest so the app can read it at
        // runtime. The host path is not visible from within the container.
        await this.execInGuest(fullNode, instanceId, writeEnv);
      } else if (isMarketplaceAppImage(String(image))) {
        // Ensure the env file exists so docker run --env-file does not fail
        const writeEmptyEnv = `mkdir -p /opt/nairacloud/instances && touch ${envPath} && chmod 600 ${envPath}`;
        await this.execOnNode(fullNode, writeEmptyEnv);
        await this.execInGuest(fullNode, instanceId, writeEmptyEnv);
      }
      if (isMarketplaceAppImage(String(image))) {
        await this.progress(instanceId, instance.userId, 'installing-app');
        const originPort = await installMarketplaceAppInGuest({
          image: String(image),
          // Base64-encode the script to avoid SSH+bash shell mangling of
          // special characters (&&, ||, &, >, quotes, newlines).
          exec: async (script) => {
            const encoded = Buffer.from(script).toString('base64');
            await this.execOnNode(fullNode, `echo '${encoded}' | base64 -d | bash`);
          },
          envFile: envPath,
        });
        if (originPort) {
          const appRecord = await AppModel.findOne({ slug: String(image) }).lean();
          const appName = (appRecord as any)?.name || String(image);
          const currentInst = await InstanceModel.findById(instanceId).lean();
          const existingApp = (currentInst as any)?.installedApp;
          const installId = existingApp?.installId || String(image).slice(0, 4);
          const routeLabel = existingApp?.routeLabel || installId;
          const routes = [
            { label: 'web', originPort: 80, customDomains: [] as string[] },
            { label: routeLabel, originPort, customDomains: [] as string[] },
          ];
          await InstanceModel.updateOne(
            { _id: instanceId },
            {
              $set: {
                webOriginPort: 80,
                routes,
                installedApp: {
                  slug: String(image),
                  name: appName,
                  installId,
                  routeLabel,
                  originPort,
                  installedAt: new Date(),
                },
              },
            },
          );
          await this.pushSiteRoutes(
            {
              id: instance.id,
              hostname: instance.hostname,
              nodeId: node.id,
              routes,
              webOriginPort: 80,
              customDomains: (instance as any).customDomains,
            },
            node as any,
            adapter,
            ref.externalId || instance.providerRef,
          );
        }
      }
    } catch (err) {
      this.logger.warn(`rebuild env/app ${instance.id}: ${err instanceof Error ? err.message : String(err)}`);
      await InstanceModel.updateOne(
        { _id: instance.id },
        {
          $set: {
            status: InstanceStatus.ERROR,
            errorMessage: err instanceof Error ? err.message : String(err),
          },
        },
      );
      try {
        await this.realtime.instanceStatus(instance.id, instance.userId, InstanceStatus.ERROR);
      } catch {}
      throw err;
    }

    try {
      await this.notifications.instanceStatus(instanceId);
    } catch (err) {
      this.logger.error(`Rebuild notification failed for ${instanceId}: ${err}`);
    }
  }

  /** Push HTTP site routes (label → Hosts + origin) to the node edge. */
  private async pushSiteRoutes(
    instance: {
      id: string;
      hostname: string;
      nodeId?: string | null;
      routes?: unknown;
      webOriginPort?: number;
      customDomains?: string[];
    },
    node: { id: string; provider: string; ip?: string; ipv6?: string },
    adapter: ReturnType<AdapterRegistry['forNode']>,
    externalId?: string | null,
  ) {
    try {
      const routes = normalizeRoutes(instance.routes, {
        webOriginPort: instance.webOriginPort,
        customDomains: instance.customDomains,
      });
      await this.platformDns.syncInstance(instance, routes, node.ip, node.ipv6);
      const payload = routes.map((r) => ({
        label: r.label,
        originPort: r.originPort,
        hosts: hostsForRoute(r, instance.hostname, node.ip, node.ipv6),
      }));
      const ref = {
        instanceId: instance.id,
        nodeId: instance.nodeId ?? node.id,
        provider: node.provider,
        externalId: externalId ?? instance.id,
      };
      if (typeof adapter.setInstanceRoutes === 'function') {
        await adapter.setInstanceRoutes(ref, payload);
        return;
      }
      const web = routes.find((r) => r.label === 'web') ?? routes[0];
      await adapter.setInstanceDomains(
        ref,
        hostsForRoute(web, instance.hostname, node.ip, node.ipv6),
        web?.originPort ?? 80,
      );
    } catch (err) {
      this.logger.warn(
        `pushSiteRoutes ${instance.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async NodeById(id: string) {
    return (await NodeModel.findOne({ _id: id }).lean()) as any;
  }

  /** Run a shell script inside the guest via node SSH + docker exec. */
  private async execInGuest(
    node: { ip?: string | null; sshPasswordEnc?: string | null },
    instanceId: string,
    script: string,
  ): Promise<void> {
    const ip = node.ip;
    if (!ip) throw new Error('node ip missing');
    const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
    if (!encKey || !node.sshPasswordEnc) throw new Error('node ssh credentials missing');
    const password = aes256GcmDecrypt(String(node.sshPasswordEnc), encKey);
    const container = `nc-${instanceId}`;
    // Pass the command as a single quoted string to ssh so the remote shell
    // interprets it correctly.
    const escapedScript = script.replace(/'/g, "'\\''");
    const result = spawnSync(
      '/usr/bin/sshpass',
      [
        '-e',
        'ssh',
        '-o',
        'StrictHostKeyChecking=no',
        '-o',
        'ConnectTimeout=20',
        `root@${ip}`,
        `docker exec ${container} sh -c '${escapedScript}'`,
      ],
      {
        env: { ...process.env, SSHPASS: password },
        encoding: 'utf8',
        timeout: 180_000,
      },
    );
    if (result.status !== 0) {
      throw new Error((result.stderr || result.stdout || `exit ${result.status}`).slice(0, 500));
    }
  }

  private async execOnNode(
    node: { ip?: string | null; sshPasswordEnc?: string | null },
    script: string,
  ): Promise<void> {
    const ip = node.ip;
    if (!ip) throw new Error('node ip missing');
    const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
    if (!encKey || !node.sshPasswordEnc) throw new Error('node ssh credentials missing');
    const password = aes256GcmDecrypt(String(node.sshPasswordEnc), encKey);
    // Pass the command as a single quoted string to ssh so the remote shell
    // interprets it correctly (spawnSync passes separate args which ssh/mkdir
    // misreads, causing "mkdir: missing operand").
    const escapedScript = script.replace(/'/g, "'\\''");
    const result = spawnSync(
      '/usr/bin/sshpass',
      [
        '-e',
        'ssh',
        '-o',
        'StrictHostKeyChecking=no',
        '-o',
        'ConnectTimeout=20',
        `root@${ip}`,
        `bash -c '${escapedScript}'`,
      ],
      {
        env: { ...process.env, SSHPASS: password },
        encoding: 'utf8',
        timeout: 300_000,
      },
    );
    if (result.status !== 0) {
      throw new Error((result.stderr || result.stdout || `exit ${result.status}`).slice(0, 500));
    }
  }

  /** Remove managed service containers and other per-instance runtime
   * artifacts from the node before a rebuild, so the new image starts clean
   * without port conflicts or stale containers. Best-effort: failures are
   * logged but not fatal, since createInstance (docker rm -f) still wipes the
   * guest container itself. */
  private async wipeInstanceOnNode(
    node: { ip?: string | null; sshPasswordEnc?: string | null },
    instanceId: string,
  ): Promise<void> {
    const ip = node.ip;
    if (!ip) return;
    const encKey = this.config.get<string>('ONBOARD_ENC_KEY') || '';
    if (!encKey || !node.sshPasswordEnc) return;
    const password = aes256GcmDecrypt(String(node.sshPasswordEnc), encKey);
    const svcContainers = [
      `nc-${instanceId}-postgres`,
      `nc-${instanceId}-redis`,
      `nc-${instanceId}-mysql`,
      'n8n',
      'chatwoot',
      'wordpress',
      'nextcloud',
      'mattermost',
      'jenkins',
      'plane',
      'appwrite',
      'supabase',
      'rakazo',
    ];
    const rmCmd = `docker rm -f ${svcContainers.join(' ')} 2>/dev/null || true; pkill -f '/usr/local/bin/gitea web' 2>/dev/null || true; rm -f /opt/nairacloud/instances/${instanceId}.env 2>/dev/null || true`;
    const escapedRm = rmCmd.replace(/'/g, "'\\''");
    spawnSync(
      '/usr/bin/sshpass',
      ['-e', 'ssh', '-o', 'StrictHostKeyChecking=no', '-o', 'ConnectTimeout=20', `root@${ip}`, `bash -c '${escapedRm}'`],
      { env: { ...process.env, SSHPASS: password }, encoding: 'utf8', timeout: 60_000 },
    );
  }

  private async progress(instanceId: string, userId: string, step: string) {
    await this.realtime.provisioningProgress(instanceId, userId, step);
  }

  /** Resolve a ProviderAdapter for a node, honoring its persisted agentUrl/secret. */
  private adapterFor(node: {
    id: string;
    provider: string;
    agentUrl?: string | null;
    agentHmacSecret?: string | null;
  }) {
    let hmacSecret: string | undefined;
    if (node.agentHmacSecret) {
      hmacSecret = aes256GcmDecrypt(
        node.agentHmacSecret,
        this.config.get<string>('ONBOARD_ENC_KEY', ''),
      );
    }
    return this.adapters.forNode({
      id: node.id,
      provider: node.provider,
      agentUrl: node.agentUrl ?? undefined,
      hmacSecret,
    });
  }
}
