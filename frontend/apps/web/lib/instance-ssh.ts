/** Resolve the public SSH endpoint for a customer instance.
 *
 * Instance.sshPort is the host-mapped port (e.g. 22000). Node.sshPort is the
 * node's own SSH (almost always 22) and must NEVER be used for instance login.
 * Instance.ip is often the container address (172.x); prefer node.ip.
 */

export type InstanceSshSource = {
  ip?: string | null | undefined;
  sshPort?: number | string | null | undefined;
  actualSshPort?: number | string | null | undefined;
  portMappings?: Array<{ hostPort?: number | string | null | undefined }> | null | undefined;
  node?:
    | string
    | {
        ip?: string | null | undefined;
        name?: string | null | undefined;
        region?: string | null | undefined;
        /** Node admin SSH — ignore for instance connection. */
        sshPort?: number | string | null | undefined;
      }
    | null
    | undefined;
};

function isPrivateIp(ip: string): boolean {
  return (
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip === "127.0.0.1" ||
    ip === "::1"
  );
}

export function resolveInstanceSshHost(raw: InstanceSshSource): string {
  const node = typeof raw.node === "object" && raw.node ? raw.node : null;
  const nodeIp = String(node?.ip ?? "").trim();
  const instanceIp = String(raw.ip ?? "").trim();
  if (nodeIp && !isPrivateIp(nodeIp)) return nodeIp;
  if (instanceIp && !isPrivateIp(instanceIp)) return instanceIp;
  if (nodeIp) return nodeIp;
  return instanceIp;
}

export function resolveInstanceSshPort(raw: InstanceSshSource): number {
  // Prefer the agent-reported port (real, current), then the DB value.
  const direct = Number(raw.actualSshPort ?? raw.sshPort);
  if (Number.isFinite(direct) && direct > 0 && direct <= 65535) return direct;

  const mapped = raw.portMappings?.find((p) => {
    const n = Number(p?.hostPort);
    return Number.isFinite(n) && n > 0;
  });
  if (mapped) {
    const n = Number(mapped.hostPort);
    if (Number.isFinite(n) && n > 0 && n <= 65535) return n;
  }

  return 22;
}

/** Canonical OpenSSH form: options before destination. */
export function sshCommand(host: string, port: number): string | null {
  if (!host) return null;
  return port && port !== 22 ? `ssh -p ${port} root@${host}` : `ssh root@${host}`;
}

export function sshCopyIdCommand(host: string, port: number): string | null {
  if (!host) return null;
  return port && port !== 22
    ? `ssh-copy-id -i ~/.ssh/id_ed25519.pub -p ${port} root@${host}`
    : `ssh-copy-id -i ~/.ssh/id_ed25519.pub root@${host}`;
}
