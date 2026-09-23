export type InstanceSpec = {
  instanceId: string;
  hostname: string;
  image: string;
  cpu: number;
  ramMb: number;
  storageGb: number;
  sshPublicKey: string;
  rootPassword?: string;
  nodeId: string;
  metadata?: Record<string, string>;
};

export type ProviderInstanceRef = {
  instanceId: string;
  nodeId: string;
  provider: string;
  /** Provider/agent-side identifier (container id / name). */
  externalId: string;
  ip?: string | null;
  sshPort?: number | null;
};

export type InstanceMetrics = {
  cpuPct: number;
  ramMb: number;
  diskGb: number;
  networkMb: number;
  timestamp: Date;
};

export type NodeCapacity = {
  nodeId: string;
  totalCpu: number;
  totalRamMb: number;
  totalStorageGb: number;
  usedCpu: number;
  usedRamMb: number;
  usedStorageGb: number;
};

/**
 * A Docker container discovered on a node. Includes pre-existing containers
 * the control plane never created, so a newly-added server's sellable
 * capacity reflects what is actually running.
 */
export type ContainerInfo = {
  id: string;
  name: string;
  image: string;
  cpuLimit: number;
  ramMb: number;
  storageGb: number;
};

export type ConsoleStream = {
  /** Agent websocket URL the gateway should proxy. */
  url: string;
  token: string;
};

/**
 * Host-level operations that differ per upstream provider (InterServer vs Contabo).
 * Instance-level ops go through the Go agent regardless of provider.
 */
export type HostOperation = 'reboot' | 'reinstall' | 'resize';
