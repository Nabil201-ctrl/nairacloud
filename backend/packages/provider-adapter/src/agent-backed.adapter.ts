import type { ProviderAdapter } from './adapter.interface';
import { AgentClient } from './agent.client';
import type {
  ConsoleStream,
  ContainerInfo,
  InstanceHealth,
  InstanceMetrics,
  InstanceSpec,
  NodeCapacity,
  ProviderInstanceRef,
} from './types';

/**
 * Shared implementation: instance lifecycle is always the Go agent.
 * Provider-specific subclasses only override host-level ops (reboot host, etc.).
 */
export abstract class AgentBackedAdapter implements ProviderAdapter {
  abstract readonly provider: string;

  constructor(
    protected readonly agent: AgentClient,
    protected readonly hostApi?: HostApiClient,
  ) {}

  createInstance(spec: InstanceSpec): Promise<ProviderInstanceRef> {
    return this.agent.createInstance(spec);
  }
  deleteInstance(ref: ProviderInstanceRef): Promise<void> {
    return this.agent.deleteInstance(ref);
  }
  startInstance(ref: ProviderInstanceRef): Promise<void> {
    return this.agent.startInstance(ref);
  }
  stopInstance(ref: ProviderInstanceRef): Promise<void> {
    return this.agent.stopInstance(ref);
  }
  restartInstance(ref: ProviderInstanceRef): Promise<void> {
    return this.agent.restartInstance(ref);
  }
  rebuildInstance(ref: ProviderInstanceRef, image: string): Promise<ProviderInstanceRef> {
    return this.agent.rebuildInstance(ref, image);
  }
  getMetrics(ref: ProviderInstanceRef): Promise<InstanceMetrics> {
    return this.agent.getMetrics(ref);
  }
  getInstanceHealth(ref: ProviderInstanceRef): Promise<InstanceHealth> {
    return this.agent.getInstanceHealth(ref);
  }
  getNodeCapacity(nodeId: string): Promise<NodeCapacity> {
    return this.agent.getNodeCapacity(nodeId);
  }
  getConsole(ref: ProviderInstanceRef): Promise<ConsoleStream> {
    return this.agent.getConsole(ref);
  }
  listContainers(): Promise<ContainerInfo[]> {
    return this.agent.listContainers();
  }
  redeployAgent(payload: {
    version: string;
    releaseId: string;
    sha256: string;
    url?: string;
  }): Promise<{ ok: boolean; action?: string; version?: string }> {
    return this.agent.redeployAgent(payload);
  }

  /** Host-level. Default no-op; provider adapters override. */
  async rebootHost(): Promise<void> {
    if (this.hostApi) await this.hostApi.reboot();
  }
}

export interface HostApiClient {
  reboot(): Promise<void>;
  resize?(cpu: number, ramMb: number): Promise<void>;
}
