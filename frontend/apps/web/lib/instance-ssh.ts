/** Resolve the public SSH endpoint for a customer instance.
 *
 * Instance.sshPort is the host-mapped port (e.g. 22000). Node.sshPort is the
 * node's own SSH (almost always 22) and must NEVER be used for instance login.
 * Instance.ip is often the container address (172.x); prefer node.ip.
 *
 * Several guests share one node public IP on different ports. OpenSSH keys
 * known_hosts by IP alone by default, so hopping between ports triggers
 * WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED. We pin HostKeyAlias to the
 * cluster hostname so each guest keeps its own host-key entry.
 */

export type InstanceSshSource = {
  ip?: string | null | undefined;
  sshPort?: number | string | null | undefined;
  actualSshPort?: number | string | null | undefined;
  hostname?: string | null | undefined;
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

/** Stable known_hosts key so same node IP + different ports do not clash. */
export function sshHostKeyAlias(hostname: string): string | null {
  const h = String(hostname ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  if (!h) return null;
  return `nc-${h}`;
}

function resolveAlias(hostnameOrAlias?: string | null): string | null {
  const raw = String(hostnameOrAlias ?? "").trim();
  if (!raw) return null;
  if (raw.startsWith("nc-")) return raw.replace(/[^a-z0-9-]/gi, "").toLowerCase() || null;
  return sshHostKeyAlias(raw);
}

/** Canonical OpenSSH form: options before destination. */
export function sshCommand(
  host: string,
  port: number,
  hostnameOrAlias?: string | null,
): string | null {
  if (!host) return null;
  const alias = resolveAlias(hostnameOrAlias);
  const parts = ["ssh"];
  if (alias) {
    parts.push(`-o HostKeyAlias=${alias}`, "-o StrictHostKeyChecking=accept-new");
  }
  if (port && port !== 22) parts.push("-p", String(port));
  parts.push(`root@${host}`);
  return parts.join(" ");
}

export function sshCopyIdCommand(
  host: string,
  port: number,
  hostnameOrAlias?: string | null,
): string | null {
  if (!host) return null;
  const alias = resolveAlias(hostnameOrAlias);
  const parts = ["ssh-copy-id", "-i", "~/.ssh/id_ed25519.pub"];
  if (alias) {
    parts.push(`-o HostKeyAlias=${alias}`, "-o StrictHostKeyChecking=accept-new");
  }
  if (port && port !== 22) parts.push("-p", String(port));
  parts.push(`root@${host}`);
  return parts.join(" ");
}

/**
 * Drop into ~/.ssh/config once; then `ssh nc-<hostname>` works without -p or
 * keygen -R when switching between guests on the same node IP.
 */
export function sshConfigSnippet(
  host: string,
  port: number,
  hostname: string,
): string | null {
  if (!host || !hostname) return null;
  const alias = sshHostKeyAlias(hostname);
  if (!alias) return null;
  return [
    `Host ${alias}`,
    `  HostName ${host}`,
    `  Port ${port && port > 0 ? port : 22}`,
    `  User root`,
    `  HostKeyAlias ${alias}`,
    `  StrictHostKeyChecking accept-new`,
  ].join("\n");
}

/** Short connect name after the alias is installed in ~/.ssh/config. */
export function sshAliasCommand(hostname: string): string | null {
  const alias = sshHostKeyAlias(hostname);
  return alias ? `ssh ${alias}` : null;
}

/**
 * One-shot shell: write/replace the Host block in ~/.ssh/config.
 * `ssh nc-<hostname>` only resolves after this runs (it is not DNS).
 */
export function sshConfigInstallCommand(
  host: string,
  port: number,
  hostname: string,
): string | null {
  const block = sshConfigSnippet(host, port, hostname);
  const alias = sshHostKeyAlias(hostname);
  if (!block || !alias) return null;
  // Strip a previous block for this Host, then append the fresh one.
  return [
    `mkdir -p ~/.ssh && chmod 700 ~/.ssh`,
    `touch ~/.ssh/config && chmod 600 ~/.ssh/config`,
    `tmp=$(mktemp) && awk -v h='${alias}' 'BEGIN{s=0} $1=="Host" && $2==h{s=1; next} $1=="Host"{s=0} !s' ~/.ssh/config > "$tmp" && mv "$tmp" ~/.ssh/config`,
    `cat >> ~/.ssh/config <<'NC_SSH_EOF'`,
    block,
    `NC_SSH_EOF`,
  ].join("\n");
}
