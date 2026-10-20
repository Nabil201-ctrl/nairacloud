# NairaCloud Architecture — Control Plane & Runtime

> **TL;DR** — The platform is split into a **control plane** (NestJS, MongoDB, BullMQ) and **compute nodes** (Go node-agent + Docker or Incus). Instances are the customer-facing abstraction; containers are an implementation detail. Opt-in `Node.runtime=incus` enables the secure controlled host stack — see [`SECURE_HOST.md`](./SECURE_HOST.md).

---

## High-Level Flow

```text
CUSTOMER (Dashboard/API)
        │
        ▼
CONTROL PLANE (api.nairacloud.com)
  ├── Auth / RBAC / MFA
  ├── Instances / Plans / Billing
  ├── Scheduler (best-fit, headroom)
  ├── IPAM (routed IPv4 pools)
  ├── Provisioning (engine + bridges)
  └── Audit / Metrics / Usage
        │
        ▼  (HMAC-authenticated HTTP)
COMPUTE NODE (node-agent on the port recorded in `Node.agentUrl`)
  ├── Runtime: Docker (default) or Incus (secure controlled, Ubuntu LTS)
  ├── Storage: Docker disk images OR Incus ZFS/dir volume size
  ├── Network RPCs (route/unroute/firewall)
  ├── Host hardening (Incus): UFW + Fail2Ban + unattended-upgrades
  └── Falco + watchdog (both runtimes)
        │
        ▼
INSTANCE (isolated container)
  ├── Private IP (10.20.0.x)
  ├── Public IP (routed) or host port (shared)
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
| `packages/mongoose` | MongoDB schemas (User, Instance, Node, Plan, IpAllocation, AuditLog) |
| `packages/provider-adapter` | Abstract runtime interface (`ProviderAdapter`) |
| `packages/instance-platform` | Engine library (scheduler, IPAM, provisioning, security) |

### Key Services

| Service | Role |
|---------|------|
| `InstancesService` | CRUD + ownership checks + provisioning trigger |
| `ProvisioningService` | Legacy path (being migrated to engine) |
| `SchedulerService` | Best-fit placement with headroom reservation |
| `ResourceGovernorService` | Layer 11: per-tenant resource limits |
| `AuditLogService` | Append-only audit trail |
| `NodeService` | Node registration, health, capacity |

---

## Compute Node (Go node-agent)

| Component | File | Responsibility |
|-----------|------|----------------|
| HTTP server | `internal/server/server.go` | HMAC auth, RPC handlers |
| Docker runtime | `internal/runtime/docker.go` | Create/Delete/Start/Stop/Rebuild, disk images |
| Network RPCs | `internal/server/network.go` | `routeIp`/`unrouteIp`/`applyFirewall` |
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
| `POST /agent/v1/network/route` | `ip route add <pub>/32 via <priv>` |
| `POST /agent/v1/network/unroute` | `ip route del` + drop iptables chain |
| `POST /agent/v1/network/firewall-apply` | Per-instance iptables chain |
| `POST /agent/v1/redeploy` | Binary self-upgrade (zero instance downtime) |
| `POST /agent/v1/fix-host-firewall` | Cleanup host DNAT rules |

---

## Engine Library (`packages/instance-platform`)

Runtime-agnostic orchestration core:

| Component | File | Purpose |
|-----------|------|---------|
| `InstanceScheduler` | `engine/scheduler.ts` | Best-fit placement, headroom |
| `ProvisioningEngine` | `engine/provisioning.ts` | Provision flow with rollback |
| `SecureProvisioningEngine` | `security.ts` | AuthZ + audit + cleanup wrapper |
| `IPAM` | `ipam.ts` | Pool management, allocate/release |
| `InstanceStore` | `bridges.ts` | Mongoose-backed persistence |
| `CapacityStore` | `bridges.ts` | Mongoose-backed capacity |
| `ProviderAdapterBridge` | `bridges.ts` | Engine ↔ Backend adapter |
| `IPAM` | `MongooseIpam` | Persistent IP allocation |

---

## Data Flow: Provisioning (Routed Mode)

```text
1. Customer creates instance (API)
   └── plan: capSet=docker, networkMode=routed

2. Control plane
   ├── Payment verification (payment-status endpoint)
   ├── IPAM.allocate(instanceId, nodeId) → {ip: 185.0.0.11, nodeId}
   ├── Scheduler.selectNode(ask) → nodeId
   ├── CapacityStore.reserve(nodeId, ask) → atomic
   └── InstanceStore.assignToNode(instanceId, nodeId)

3. Node agent (via ProviderAdapterBridge)
   ├── DockerRuntime.Create(spec) → Ref {privateIp: 10.20.0.2, sshPort: 22}
   ├── network/route {publicIp: 185.0.0.11, privateIp: 10.20.0.2}
   │   └── ip route add 185.0.0.11/32 via 10.20.0.2
   ├── network/firewall-apply {publicIp: 185.0.0.11, rules: [...]}
   │   └── iptables: NAIRACLOUD-<id> chain + FORWARD jump
   └── InstanceStore.setNetworking(instanceId, {publicIp, privateIp, sshPort, portMappings})

4. Instance status → RUNNING
   Customer connects: ssh root@185.0.0.11
```

---

## Security Layers (Defense in Depth)

| Layer | Control Plane | Node Agent | Instance |
|-------|---------------|------------|----------|
| 1. Tenant isolation | `assertOwnership` (IDOR fail-closed) | N/A | Non-enumerable IDs |
| 2. Host security | N/A | Caps/seccomp/AppArmor/read-only | Disk image isolation |
| 3. Network | IPAM ownership, per-instance firewall | iptables chains, egress deny | Private IP + routed public |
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

---

## Network Planes

### Management Plane (Platform → Node)
- Node agent on the per-node port recorded in `Node.agentUrl` (HMAC auth).
  `AGENT_PORT` (default 8443) is only the *start* of the scan — onboarding takes
  the first free port and stores it, so nodes do not necessarily share a port.
- Control plane → node commands (provision, health, capacity)
- Customers **never** access this

### Data Plane (Customer ↔ Instance)
- **Routed**: Customer → instance public IP → node routes to private IP
- **Shared**: Customer → host IP:hostPort → DNAT → instance
- Inter-instance traffic: **blocked** (FORWARD DROP docker0→docker0)
- Egress: deny-by-default (SMTP, metadata, control plane)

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
| Public IP | IPAM-allocated, stable across rebuild/migration |
| Private IP | Reassigned on rebuild, node routes to new |
| SSH port | Persisted across rebuild |
| Service ports | Persisted via `portMappings` |

---

## Monitoring & Observability

| Metric | Source |
|--------|--------|
| Instance health | `GET /agent/v1/instances/:id/health` (Docker + container) |
| Resource usage | `GET /agent/v1/instances/:id/metrics` (CPU/RAM/Disk/Net) |
| Node capacity | `GET /agent/v1/capacity` (total/used) |
| Audit trail | `AuditLog` collection (append-only) |
| Billing/usage | `UsageMetric` + `UsageRollup` (per-minute rollups) |
| Real-time logs | WebSocket gateway → instance Docker logs |

---

## Deployment Guides (User-Facing)

| Guide | Path |
|-------|------|
| Web App (compose + Caddy) | `docs/WEB_APP.md` |
| API Service | `docs/API_DEPLOYMENT.md` |
| Backend Worker | `docs/BACKEND_SERVICE.md` |
| Static Website / SPA | `docs/WEBSITE_DEPLOYMENT.md` |
| WebSocket Service | `docs/WEBSOCKET_DEPLOYMENT.md` |
| Caddy Reference | `docs/CADDY_GUIDE.md` |

---

## Security Model (User-Facing)

See `docs/SECURITY_MODEL.md` for capability profiles, network isolation, disk isolation, and threat model.