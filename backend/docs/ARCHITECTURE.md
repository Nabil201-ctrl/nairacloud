# NairaCloud Architecture — Control Plane, Nodes, and the Edge

> **TL;DR** — The platform is split into a **control plane** (NestJS, MongoDB, BullMQ) and **compute nodes** (Go node-agent + Docker or Incus). Every node runs one Caddy edge on `:80`/`:443`; sites are routed by Host header to the right instance. Many instances can host many sites on one node.

---

## High-Level Flow

```text
CUSTOMER (Dashboard/API)
        │
        ▼
CONTROL PLANE (api.nairacloud.xyz)
  ├── Auth / RBAC / MFA
  ├── Instances / Plans / Billing
  ├── Scheduler (best-fit, headroom)
  ├── Published-port allocation
  ├── Provisioning (engine + bridges)
  └── Audit / Metrics / Usage
        │
        ▼  (HMAC-authenticated HTTP)
COMPUTE NODE (node-agent on the port recorded in `Node.agentUrl`)
  ├── Runtime: Docker (default) or Incus (secure controlled, Ubuntu LTS)
  ├── Storage: Docker disk images OR Incus ZFS/dir volume size
  ├── Edge: Caddy on :80/:443, Host-header routing, on-demand TLS
  ├── Ports: unique SSH + published TCP ports (DNAT)
  ├── Host hardening (Incus): UFW + Fail2Ban + unattended-upgrades
  └── Falco + watchdog (both runtimes)
        │
        ▼
INSTANCE (isolated container)
  ├── Private IP (10.20.0.x)
  ├── Shared node IPv4 + unique SSH host port
  ├── Public HTTPS hosts: {hostname}.nairacloud.xyz (web) / {label}-{hostname}.nairacloud.xyz (+ sslip aliases); multi-site per instance
  ├── Disk quota sized to plan
  ├── Capability profile (minimal/docker/full) — DinD/full on Docker nodes only
  └── Customer workloads
```

---

## Control Plane (NestJS + MongoDB)

| Module | Responsibility |
|--------|----------------|
| `apps/api` | REST API, OpenAPI, WebSocket gateway |
| `apps/worker` | BullMQ jobs (provisioning, rebuild, billing, cleanup) |
| `apps/ws-gateway` | Real-time logs, console, metrics streaming |
| `packages/domain` | Business logic (Instances, Nodes, Plans, Billing, Scheduler) |
| `packages/mongoose` | MongoDB schemas (User, Instance, Node, Plan, AuditLog) |
| `packages/provider-adapter` | Abstract runtime interface (`ProviderAdapter`) |
| `packages/instance-platform` | Engine library (scheduler, provisioning, security) |

### Key Services

| Service | Role |
|---------|------|
| `InstancesService` | CRUD + ownership checks + website/domain/port controls |
| `ProvisioningService` | Provisioning path (engine + legacy bridge) |
| `SchedulerService` | Best-fit placement with headroom reservation |
| `ResourceGovernorService` | Per-tenant resource limits |
| `AuditLogService` | Append-only audit trail |
| `NodeService` | Node registration, health, capacity |
| `MigrationsService` / `MigrationExecutor` | Read-only source discovery, compatibility assessment, approved file/DB transfer, customer-confirmed cutover ([`MIGRATION.md`](./MIGRATION.md)) |

---

## Compute Node (Go node-agent)

| Component | File | Responsibility |
|-----------|------|----------------|
| HTTP server | `internal/server/server.go` | HMAC auth, RPC handlers |
| Docker runtime | `internal/runtime/docker.go` | Create/Delete/Start/Stop/Rebuild, disk images |
| Edge manager | `internal/edge/edge.go` | Host routing, Caddyfile rendering, TLS ask, reload |
| Docker edge integration | `internal/runtime/docker_edge.go` | Builds sites from running containers, origin port/domain persistence |
| Network RPCs | `internal/server/network.go` | Legacy `routeIp`/`unrouteIp`/firewall helpers |
| Seccomp/AppArmor | `internal/runtime/docker.go` | Profile loading + application |
| Disk isolation | `internal/runtime/docker.go` | Sparse ext4 images, loop mount |

### Node-Agent RPCs

| Endpoint | Purpose |
|----------|---------|
| `POST /agent/v1/instances` | Create instance (Spec → Ref) |
| `DELETE /agent/v1/instances/:id` | Delete instance |
| `POST /agent/v1/instances/:id/start\|stop\|restart` | Lifecycle |
| `POST /agent/v1/instances/:id/rebuild` | Re-image, preserve disk + network identity |
| `GET /agent/v1/instances/:id/metrics` | CPU/RAM/Disk/Net |
| `GET /agent/v1/instances/:id/health` | Container + Docker health |
| `PUT /agent/v1/instances/:id/domains` | Set custom domains + website origin port |
| `POST /agent/v1/instances/:id/ports` | Publish a TCP port (DNAT) |
| `DELETE /agent/v1/instances/:id/ports/:hostPort` | Remove a published TCP port |
| `POST /agent/v1/redeploy` | Binary self-upgrade (zero instance downtime) |
| `POST /agent/v1/fix-host-firewall` | Cleanup host firewall rules |

---

## The Node Edge

A node can host many instances, so public HTTP(S) cannot be “first container on port 80”. Each node runs one Caddy process:

```text
Internet
  │  Host: 62.171.155.107.my-site.sslip.io
  ▼
Caddy (:80/:443, node)
  ├── Host match → 172.17.0.5:8080   (instance A)
  ├── Host match → 172.17.0.6:3000   (instance B)
  ├── custom domains → matching instance origin
  └── node IP / unknown Host → 404
```

Key rules:

1. **One Host maps to one origin.** Duplicate Host claims are dropped before rendering; Caddy would otherwise reject the entire config and take every site offline.
2. **Unknown Hosts return 404.** A tenant never falls through to another tenant.
3. **An instance may have many sites** (`routes[]`: label + originPort, max 10). The default `web` site gets `{hostname}.nairacloud.xyz`; other labels get `{label}-{hostname}.nairacloud.xyz`.
4. **sslip alias is IP-first:** `<node-ip>.{hostname}.sslip.io` for `web`, `<node-ip>.{label}-{hostname}.sslip.io` otherwise. sslip.io reads the first four numeric labels, so a hostname-first URL breaks names that end in a digit.
5. **TLS terminates at the edge.** The edge proxies plain HTTP to each site's origin port. Customer Caddy is optional (path routing on an internal port such as `8080`).
6. **Custom domains use on-demand TLS** after DNS points at the node and the name is attached to a site (`routeLabel`).
7. **Reloads are retried.** The agent records the applied config hash; a failed reload stays pending and is retried on the next heal.

---

## Data Flow: Provisioning

```text
1. Customer creates instance (API)
   └── plan: capSet=docker (or minimal/full), shared node networking

2. Control plane
   ├── Payment verification (payment-status endpoint)
   ├── Scheduler.selectNode(ask) → nodeId
   ├── CapacityStore.reserve(nodeId, ask) → atomic
   └── InstanceStore.assignToNode(instanceId, nodeId)

3. Node agent (via ProviderAdapterBridge)
   ├── DockerRuntime.Create(spec) → Ref {privateIp, sshPort}
   ├── allocate unique SSH host port + optional published app ports
   ├── seed routes: [{label: web, originPort: 80}] → SetRoutes Hosts
   │   <hostname>.nairacloud.xyz + <node-ip>.<hostname>.sslip.io
   └── InstanceStore.setNetworking(instanceId, {privateIp, sshPort, portMappings})

4. Instance status → RUNNING
   Customer connects: ssh -p <sshPort> root@<node-ip>
   Website: https://<hostname>.nairacloud.xyz
```

The control plane pushes `SetRoutes` (or legacy `SetDomains`) when sites change;
the node re-renders the edge config and reloads Caddy.

---

## Security Layers (Defense in Depth)

| Layer | Control Plane | Node Agent | Instance |
|-------|---------------|------------|----------|
| 1. Tenant isolation | `assertOwnership` (IDOR fail-closed) | N/A | Non-enumerable IDs |
| 2. Host security | N/A | Caps/seccomp/AppArmor/read-only | Disk image isolation |
| 3. Network | Published-port ownership, domain ownership | iptables chains, egress deny, Host isolation | Private IP + shared public host |
| 4. Control plane | MFA (layer 4), RBAC, audit | HMAC auth, command allow-list | N/A |
| 5. API | Validation, rate limiting | N/A | N/A |
| 6. Node auth | N/A | HMAC + timestamp + body | N/A |
| 7. Secrets | Scrubbing in logs, revoke on delete | Credentials file (ro mount) | N/A |
| 8. SSH | Keys-only, break-glass pwd | Injected at provision | N/A |
| 9. Storage | Disk image per instance | Bind mount at /var/lib/docker | Ext4 image (plan-sized) |
| 10. Deploy | Isolated compose stacks | N/A | N/A |
| 11. Resource abuse | ResourceGovernor (wired) | Caps, pids-limit, memory | N/A |
| 12. DDoS | Network separation | Host FORWARD DROP | N/A |
| 13. Monitoring | AuditLog, metrics | Health endpoint | N/A |
| 14. Backup | Encrypted, isolated (future) | N/A | N/A |
| 15. Provision/delete | SecureProvisioningEngine | InstanceCleanUp | N/A |
| 16. Supply chain | Trusted base images (future) | N/A | N/A |
| 17. Migration | SSRF guard, host-key pinning, encrypted TTL credentials, scrubbed logs, read-only discovery | N/A | Customer code runs only in the destination guest |

---

## Network Planes

### Management Plane (Platform → Node)
- Node agent on the per-node port recorded in `Node.agentUrl` (HMAC auth).
  `AGENT_PORT` (default 8443) is only the *start* of the scan — onboarding takes
  the first free port and stores it, so nodes do not necessarily share a port.
- Control plane → node commands (provision, health, capacity).
- Customers **never** access this.

### Data Plane (Customer ↔ Instance)
- **SSH**: `ssh -p <sshPort> root@<node-ip>` → DNAT to instance port 22.
- **HTTP(S)**: `https://{hostname}.nairacloud.xyz` (web) or `https://{label}-{hostname}.nairacloud.xyz` → node edge → site origin port.
- **Raw TCP**: `tcp://<node-ip>:<hostPort>` → DNAT to the published container port.
- **Custom domains**: A record to node IP → edge Host match → chosen site origin.
- Inter-instance traffic: **blocked** (`FORWARD DROP docker0→docker0`).
- Egress: deny-by-default (SMTP, metadata, control plane).

There is no cluster-wide load balancer or automatic failover yet. A site lives on
one node; moving the instance changes its platform URL. A custom domain follows
DNS, so it can be re-pointed at another node.

---

## Capability Profiles (capSet)

| Profile | Runtime Flags | Use Case |
|---------|---------------|----------|
| `minimal` | AppArmor, `no-new-privileges`, baseline caps **with MKNOD, without NET_RAW**, `/proc/sys` RO, memory-swap=RAM+2Gi | Untrusted, CI, shared (default) |
| `docker` | Custom seccomp, `systempaths=unconfined`, `cgroupns=host`, + `NET_ADMIN`/`SYS_ADMIN`/`SETFCAP`/`NET_RAW` (dedicated nodes only) | Apps, Docker Compose, DinD |
| `full` | `--privileged` (dedicated nodes only) | KVM, GPU, dedicated |

Disk: XFS project quota on overlay upperdir+workdir; guest apt healed for
overlay whiteout EXDEV (`HealDpkgOverlay` + bootstrap hook). See
[`SECURITY_MODEL.md`](./SECURITY_MODEL.md) and [`AGENT.md`](./AGENT.md).

---

## Instance Identity (Stable Across Lifecycle)

| Property | Behavior |
|----------|----------|
| Instance ID | `cuid` (non-enumerable) |
| Public IPv4 | Shared node IP |
| Private IP | Reassigned on rebuild; node routes edge traffic to the new address |
| SSH port | Persisted across rebuild |
| Website hosts | `routes[]` → `{hostname}.nairacloud.xyz` (web) / `{label}-{hostname}.nairacloud.xyz`; custom domains per site |
| Website origin ports | Persisted per route; default `web` → 80 |
| Service ports | Persisted via `portMappings` |

---

## Monitoring & Observability

| Metric | Source |
|--------|--------|
| Instance health | `GET /agent/v1/instances/:id/health` (Docker + container) |
| Resource usage | `GET /agent/v1/instances/:id/metrics` (CPU/RAM/Disk/Net) |
| Node capacity | `GET /agent/v1/capacity` (total/used) |
| Audit trail | `AuditLog` collection (append-only) |
| Billing/usage | `UsageMetric` + `UsageRollup`; renewals quote `max(plan, peak, allocated*)` + traffic/MAU ([`PRICING.md`](./PRICING.md)) |
| Real-time logs | WebSocket gateway → instance Docker logs |
| Edge health | `systemctl status caddy`, `journalctl -u caddy`, `GET /agent/v1/health` |

---

## Deployment Guides (User-Facing)

| Guide | Path |
|-------|------|
| Website hosting (start here) | `docs/WEBSITE_DEPLOYMENT.md` |
| Web app (frontend + backend) | `docs/WEB_APP.md` |
| API service | `docs/API_DEPLOYMENT.md` |
| WebSocket service | `docs/WEBSOCKET_DEPLOYMENT.md` |
| Caddy reference | `docs/CADDY_GUIDE.md` |
| Node onboarding | `docs/NODE_ONBOARDING.md` |
| Security model | `docs/SECURITY_MODEL.md` |
