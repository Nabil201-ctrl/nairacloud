import { ProviderAdapterBridge } from './bridges';
import type { Instance, Resources } from '@nairacloud/instance-platform';
import type {
  InstanceSpec,
  ProviderAdapter as BackendAdapter,
  ProviderInstanceRef,
  RouteIpArgs,
  UnrouteIpArgs,
  ApplyFirewallArgs,
} from '@nairacloud/provider-adapter';

function sampleResources(overrides: Partial<Resources> = {}): Resources {
  return {
    cpu: 2,
    ramMb: 4096,
    storageGb: 80,
    capSet: 'docker',
    networkMode: 'shared',
    ...overrides,
  };
}

function sampleInstance(overrides: Partial<Instance> = {}): Instance {
  return {
    id: 'inst_abc123',
    hostname: 'demo-abc123',
    ownerId: 'u1',
    planId: 'p-docker',
    status: 'CREATING',
    resources: sampleResources(),
    storage: { volumeId: 'vol_inst_abc123', sizeGb: 80, retention: 'retain' },
    network: { networkId: 'net_n1', privateIp: '10.20.0.2', firewall: [], publicIp: undefined },
    ...overrides,
  } as Instance;
}

describe('ProviderAdapterBridge', () => {
  it('translates an engine Instance into a Backend InstanceSpec', () => {
    const bridge = new ProviderAdapterBridge({} as BackendAdapter);
    const spec: InstanceSpec = bridge.createSpec(
      sampleInstance({ resources: sampleResources({ capSet: 'full', networkMode: 'routed' }) }),
    );
    expect(spec).toMatchObject({
      instanceId: 'inst_abc123',
      hostname: 'demo-abc123',
      image: '',
      cpu: 2,
      ramMb: 4096,
      storageGb: 80,
      sshPublicKey: '',
      nodeId: '',
      capSet: 'full',
      metadata: { networkMode: 'routed', planId: 'p-docker' },
    });
    expect(spec.portMappings).toBeUndefined();
    expect(spec.rootPassword).toBeUndefined();
  });

  it('maps port mappings and node identity through', () => {
    const bridge = new ProviderAdapterBridge({} as BackendAdapter);
    const spec = bridge.createSpec(
      sampleInstance({
        nodeId: 'n-1',
        nodePublicIp: '185.0.0.10',
        nodeName: 'NODE-01',
        providerRef: 'docker://abc',
        portMappings: [
          { hostPort: 2222, containerPort: 22, protocol: 'tcp', purpose: 'ssh' },
          { hostPort: 80, containerPort: 8080, protocol: 'tcp', purpose: 'app' },
        ],
      }),
    );
    expect(spec.nodeId).toBe('n-1');
    expect(spec.nodePublicIp).toBe('185.0.0.10');
    expect(spec.nodeName).toBe('NODE-01');
    expect(spec.portMappings).toEqual([
      { hostPort: 2222, containerPort: 22 },
      { hostPort: 80, containerPort: 8080 },
    ]);
  });

  it('createInstance delegates to the backend and maps RuntimeRef', async () => {
    const calls: InstanceSpec[] = [];
    const backend: BackendAdapter = {
      createInstance: async (spec: InstanceSpec) => {
        calls.push(spec);
        return {
          instanceId: spec.instanceId,
          nodeId: spec.nodeId,
          provider: 'docker',
          externalId: 'c-' + spec.instanceId,
          ip: '10.20.0.2',
          sshPort: 22,
          portMappings: [],
        } as ProviderInstanceRef;
      },
    } as unknown as BackendAdapter;
    const bridge = new ProviderAdapterBridge(backend);
    const ref = await bridge.createInstance(
      sampleInstance({
        resources: sampleResources({ networkMode: 'routed' }),
        network: {
          networkId: 'net_n1',
          privateIp: '10.20.0.2',
          firewall: [],
          publicIp: '185.0.0.11',
        },
      }),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].instanceId).toBe('inst_abc123');
    expect(calls[0].capSet).toBe('docker');
    expect(ref).toEqual({
      externalId: 'c-inst_abc123',
      privateIp: '10.20.0.2',
      publicIp: '185.0.0.11',
      sshPort: 22,
      ports: [],
    });
  });

  it('routeIp/unrouteIp/applyFirewall delegate to the backend agent client', async () => {
    const calls: Record<string, unknown>[] = [];
    const backend: BackendAdapter = {
      routeIp: async (a: RouteIpArgs) => calls.push({ op: 'routeIp', ...a }),
      unrouteIp: async (a: UnrouteIpArgs) => calls.push({ op: 'unrouteIp', ...a }),
      applyFirewall: async (a: ApplyFirewallArgs) => calls.push({ op: 'applyFirewall', ...a }),
    } as unknown as BackendAdapter;
    const bridge = new ProviderAdapterBridge(backend);

    await bridge.routeIp({
      nodeId: 'n1',
      instanceId: 'i1',
      publicIp: '185.0.0.2',
      privateIp: '10.20.0.2',
    });
    await bridge.unrouteIp({ nodeId: 'n1', instanceId: 'i1', publicIp: '185.0.0.2' });
    await bridge.applyFirewall({
      nodeId: 'n1',
      instanceId: 'i1',
      publicIp: '185.0.0.2',
      rules: [],
    });

    expect(calls).toHaveLength(3);
    expect(calls[0]).toMatchObject({
      op: 'routeIp',
      publicIp: '185.0.0.2',
      privateIp: '10.20.0.2',
    });
    expect(calls[1]).toMatchObject({ op: 'unrouteIp', publicIp: '185.0.0.2' });
    expect(calls[2]).toMatchObject({ op: 'applyFirewall', rules: [] });
  });
});
