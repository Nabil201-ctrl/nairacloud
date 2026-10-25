/**
 * Integration test: control-plane consumption of the instance-platform engine
 * through the real adapter bridges (Mongoose-style stores replaced by fakes).
 *
 * Proves the chain: SecureProvisioningEngine.provision -> ProvisioningEngine ->
 * ProviderAdapterBridge -> BackendAdapter (createInstance / routeIp / applyFirewall),
 * with audit events and status transitions wired through.
 */
import { ConfigService } from '@nestjs/config';
import { AuditLog, InMemoryCapacityStore, InMemoryIpam } from '@nairacloud/instance-platform';
import type {
  AdapterLookup,
  InstanceStore,
  CapacityStore,
  AuditEvent,
} from '@nairacloud/instance-platform';
import type { SecureProvisioningEngine, ProvisionContext } from '@nairacloud/instance-platform';
import { InstancePlatformService, ProviderAdapterBridge } from './bridges';
import type {
  ConsoleStream,
  ContainerInfo,
  InstanceHealth,
  InstanceMetrics,
  NodeCapacity,
  ProviderAdapter as BackendAdapter,
  ProviderInstanceRef,
} from '@nairacloud/provider-adapter';

function baseInstance(overrides: Partial<ProvisionContext> = {}): ProvisionContext {
  return {
    id: 'inst_abc123',
    hostname: 'demo-abc123',
    ownerId: 'u1',
    planId: 'p-docker',
    status: 'CREATING',
    image: 'ubuntu-22.04',
    resources: { cpu: 2, ramMb: 512, storageGb: 10, capSet: 'docker', networkMode: 'shared' },
    storage: { volumeId: 'vol_inst_abc123', sizeGb: 10, retention: 'retain' },
    network: { networkId: 'net_n1', privateIp: '10.20.0.2', firewall: [], publicIp: undefined },
    ask: { cpu: 2, ramMb: 512, storageGb: 10 },
    paymentOk: true,
    partnerBuild: false,
    ...overrides,
  } as ProvisionContext;
}

class FakeStore implements InstanceStore {
  readonly calls: { assignToNode: number; setStatus: number; setNetworking: number } = {
    assignToNode: 0,
    setStatus: 0,
    setNetworking: 0,
  };
  setCtx: ProvisionContext | null = null;

  async loadProvisionContext(): Promise<ProvisionContext | null> {
    return this.setCtx;
  }
  async assignToNode(): Promise<void> {
    this.calls.assignToNode++;
  }
  async setNetworking(): Promise<void> {
    this.calls.setNetworking++;
  }
  async setStatus(): Promise<void> {
    this.calls.setStatus++;
  }
  async clearError(): Promise<void> {}
  async getOwnedIps(): Promise<string[]> {
    return [];
  }
  async releaseOwnedIp(): Promise<void> {}
}

class FakeAudit implements AuditLog {
  readonly events: AuditEvent[] = [];
  async write(ev: Omit<AuditEvent, 'timestamp'>): Promise<void> {
    this.events.push({ ...ev, timestamp: '2026-01-01T00:00:00Z' });
  }
  async query() {
    return this.events;
  }
}

function fakeBackend(): { backend: BackendAdapter; calls: Record<string, unknown[]> } {
  const calls: Record<string, unknown[]> = {
    createInstance: [],
    routeIp: [],
    unrouteIp: [],
    applyFirewall: [],
  };
  const ref: ProviderInstanceRef = {
    instanceId: 'inst_abc123',
    nodeId: 'n-1',
    provider: 'docker',
    externalId: 'c-inst_abc123',
    ip: '10.20.0.2',
    sshPort: 22,
    portMappings: [],
  };
  const backend: BackendAdapter = {
    provider: 'docker',
    createInstance: async () => {
      calls.createInstance.push('called');
      return ref;
    },
    routeIp: async (a) => {
      calls.routeIp.push(a);
    },
    unrouteIp: async (a) => {
      calls.unrouteIp.push(a);
    },
    applyFirewall: async (a) => {
      calls.applyFirewall.push(a);
    },
    deleteInstance: async () => undefined,
    startInstance: async () => undefined,
    stopInstance: async () => undefined,
    restartInstance: async () => undefined,
    rebuildInstance: async () => ref,
    setInstancePassword: async () => undefined,
    getMetrics: async (): Promise<InstanceMetrics> => ({
      cpuPct: 0,
      ramMb: 0,
      diskGb: 0,
      networkMb: 0,
      timestamp: new Date(),
    }),
    getInstanceHealth: async (): Promise<InstanceHealth> => ({
      instanceId: 'inst_abc123',
      status: 'healthy',
      running: true,
      dockerAvailable: true,
      services: [],
      runningServices: 0,
      totalServices: 0,
      checkedAt: 0,
    }),
    getNodeCapacity: async (): Promise<NodeCapacity> => ({
      nodeId: 'n-1',
      totalCpu: 4,
      totalRamMb: 4096,
      totalStorageGb: 80,
      usedCpu: 0,
      usedRamMb: 0,
      usedStorageGb: 0,
    }),
    getConsole: async (): Promise<ConsoleStream> => ({ url: '', token: '' }),
    listContainers: async (): Promise<ContainerInfo[]> => [],
    publishPort: async () => ({ hostPort: 23080, containerPort: 8080 }),
    unpublishPort: async () => undefined,
    setInstanceDomains: async () => undefined,
    redeployAgent: async () => ({ ok: true }),
  };
  return { backend, calls };
}

describe('InstancePlatformService integrations', () => {
  let svc: InstancePlatformService;
  let store: FakeStore;
  let capacity: InMemoryCapacityStore;
  let ipam: InMemoryIpam;
  let audit: FakeAudit;
  let backendMock: ReturnType<typeof fakeBackend>['calls'];
  let adapterLookup: AdapterLookup;

  beforeEach(async () => {
    // Node n-1 with enough capacity; control plane considers it ONLINE.
    capacity = new InMemoryCapacityStore();
    capacity.setNode({
      id: 'n-1',
      name: 'node-01',
      status: 'ONLINE',
      provider: 'docker',
      region: 'local',
      total: { cpu: 4, ramMb: 4096, storageGb: 80 },
      reserved: { cpu: 0, ramMb: 0, storageGb: 0 },
      allocated: { cpu: 0, ramMb: 0, storageGb: 0 },
    });

    store = new FakeStore();
    audit = new FakeAudit();
    ipam = new InMemoryIpam();
    await ipam.createPool('185.0.0.0/28', '185.0.0.10');

    const { backend, calls } = fakeBackend();
    backendMock = calls;
    adapterLookup = {
      forNode: async () => new ProviderAdapterBridge(backend),
      nodeMeta: async () => ({ ip: '62.171.155.107', name: 'node-01' }),
    };

    svc = new InstancePlatformService(
      {} as never, // AdapterRegistry (unused: adapterLookup overridden)
      new ConfigService({}),
    );
  });

  async function provisionShared(): Promise<SecureProvisioningEngine> {
    store.setCtx = baseInstance();
    const engine = svc.createSecureEngine(ipam as never, {
      store: store as unknown as InstanceStore,
      capacity: capacity as unknown as CapacityStore,
      audit: audit as unknown as AuditLog,
      adapterLookup,
    });
    return engine;
  }

  it('provision(shared) delegates createInstance and skips routing', async () => {
    const engine = await provisionShared();
    await engine.provision({ userId: 'u1', role: 'CUSTOMER', ip: '10.0.0.1' }, 'inst_abc123');

    expect(backendMock.createInstance).toHaveLength(1);
    expect(backendMock.routeIp).toHaveLength(0);
    expect(backendMock.applyFirewall).toHaveLength(0);
    // shared mode still persists networking (SSH port) and marks RUNNING.
    expect(store.calls.assignToNode).toBeGreaterThanOrEqual(1);
    expect(store.calls.setNetworking).toBe(1);
    expect(store.calls.setStatus).toBeGreaterThanOrEqual(2);
    // audit: one start event (success path).
    expect(audit.events).toContainEqual(
      expect.objectContaining({ action: 'instance_created', resource: 'instance' }),
    );
  });

  it('provision(routed) allocates a public IP and programs routing + firewall via the backend', async () => {
    store.setCtx = baseInstance({
      resources: { cpu: 2, ramMb: 512, storageGb: 10, capSet: 'docker', networkMode: 'routed' },
    });
    const engine = svc.createSecureEngine(ipam as never, {
      store: store as unknown as InstanceStore,
      capacity: capacity as unknown as CapacityStore,
      audit: audit as unknown as AuditLog,
      adapterLookup,
    });

    await engine.provision({ userId: 'u1', role: 'CUSTOMER', ip: '10.0.0.1' }, 'inst_abc123');

    expect(backendMock.createInstance).toHaveLength(1);
    // Routed mode delegates to the node-agent network RPCs through the bridge.
    expect(backendMock.routeIp).toHaveLength(1);
    expect(backendMock.routeIp[0]).toMatchObject({
      publicIp: expect.any(String),
      privateIp: '10.20.0.2',
    });
    expect(backendMock.applyFirewall).toHaveLength(1);
    expect(store.calls.setNetworking).toBe(1);
  });

  it('provision(fail-closed) rejects non-owners without touching the backend', async () => {
    store.setCtx = baseInstance();
    const engine = svc.createSecureEngine(ipam as never, {
      store: store as unknown as InstanceStore,
      capacity: capacity as unknown as CapacityStore,
      audit: audit as unknown as AuditLog,
      adapterLookup,
    });

    await expect(
      engine.provision({ userId: 'other-user', role: 'CUSTOMER', ip: '10.0.0.1' }, 'inst_abc123'),
    ).rejects.toThrow(/not found/i);

    expect(backendMock.createInstance).toHaveLength(0);
    expect(backendMock.routeIp).toHaveLength(0);
  });
});
