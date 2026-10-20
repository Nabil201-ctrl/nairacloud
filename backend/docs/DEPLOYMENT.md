# Deployment

## Local

```bash
cp .env.example .env
# set DATABASE_URL (MongoDB Atlas), UPSTASH_REDIS_* / REDIS_* (TLS) — no local Mongo/Redis containers
npm install
npm run start:api:dev
npm run start:worker:dev
npm run start:ws:dev
```

Mongo schema is managed with Mongoose (`packages/mongoose`); there is no migration step or seed CLI — collection/plan seeding is done in-app (see `PlanSeeder`) or via the admin plans API. To run containers locally: `docker compose up -d redis` (a local Redis for BullMQ).

Observability stack:

```bash
docker compose --profile obs up -d
```

Grafana: http://localhost:3101 (admin/admin). Prometheus: :9090. Loki: :3100.

## Apps on the same compose network

```bash
docker compose --profile app up -d --build
```

## Node agents

Build once (linux/amd64), then upload the binary to the control plane instead of copying it host by host:

```bash
cd apps/node-agent
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o nairacloud-node-agent .
sha256sum nairacloud-node-agent
```

The binary is also baked into the API image at `/usr/local/bin/nairacloud-node-agent` (copied from `apps/node-agent/bin/node-agent`), which is what onboarding pushes to brand-new nodes.

systemd (sketch): `CONTROL_PLANE_URL`, `AGENT_HMAC_SECRET` (same as API), `NODE_NAME=NODE-01`, `NODE_PROVIDER=interserver`. Prefer mTLS in production (`AGENT_TLS_CERT`, `AGENT_TLS_KEY`).

The agent enforces the **SMTP port-25 egress block** at container create/start (`iptables FORWARD --dport 25 -j DROP`, idempotent, re-applied on restart) and pushes **per-instance usage** (docker-stats CPU/mem/network) on the heartbeat loop to `/internal/nodes/:id/metrics` — the abuse scan consumes those samples.

### Rolling out an agent update

1. Build the binary and upload it in the admin app under **Agent Releases** with a semver version (the browser sends the sha256 and the API verifies it server-side). Mark the release **active** if it should be the one-click default.
2. Press **Update Agent** on the node in **Nodes Hub** and pick the target release (or send `POST /v1/admin/nodes/:id/restart-agent` with `{ "releaseId": "..." }`; an empty body targets the active release).
3. The agent downloads the release from `GET /internal/agent-releases/:id/binary` over the HMAC-authenticated channel, verifies the sha256, self-checks the binary, keeps the old one at `/opt/nairacloud/agent.prev`, writes the release version to `/opt/nairacloud/agent.version` and re-execs itself **in place** — same PID, same supervisor, running containers untouched. The first healthy heartbeat confirms the swap; the node badge clears from `updating → vX` back to `agent vX`.
4. If the swapped process never confirms within `AGENT_SWAP_TIMEOUT_SECONDS` (default 90s), the watchdog restores `agent.prev` and re-execs it automatically.

The first agent binary on a host still has to be pushed by SSH (onboarding does this automatically); every update after that is a button press in the admin app. Verify a swap with `tail -f /opt/nairacloud/agent.log` (expect `verified … bytes`, `self-check ok`, `installed <version>`, `exec …`, `agent swap confirmed (ready)`) and `docker ps` showing untouched container uptimes.

### Website edge (HTTP/HTTPS apps)

One Caddy edge per node owns `:80`/`:443` and routes by Host header. HTTP sites do
**not** publish a host port. Each instance gets `<node-ip>.<hostname>.sslip.io`
(and an optional custom domain attached in the dashboard); the edge proxies plain
HTTP to the instance's website origin port (default 80).

- Ports `80`/`443` are never DNAT'd to a guest.
- With more than one instance on the node, the bare node IP and unknown Hosts
  return 404 so tenants cannot see each other's sites.
- Duplicate Host claims are dropped before rendering the Caddyfile.
- The agent records the applied Caddyfile hash, so a failed reload is retried on
  the next heal rather than silently skipped.

Install the edge during onboarding with `scripts/node-edge-caddy.sh --install-only`;
the agent replaces the idle config with tenant routes.

### Customer TCP port publish (non-HTTP apps)

Shared-plan instances share the node's public IPv4. SSH is on a high host port
(`SSH_PORT_START`, default 22000). Customers publish raw TCP ports from the
dashboard **Networking** tab (`POST /v1/instances/:id/ports`):

- The agent allocates a host port from `APP_PORT_START` (default 23000) and installs
  an iptables DNAT to the container IP — **no guest recreate**, disk untouched.
- Deny list: container ports 25, 137–139, 445, 1900, 5353 (and SSH 22).
- Cap: `NAIRACLOUD_MAX_PORTS_PER_INSTANCE` (default 10, includes SSH).
- Customers never choose the host port; public address is `tcp://<node-ip>:<hostPort>`.
- Use this for databases, game servers, MQTT, or raw gRPC — not for websites.

Roll the node agent after this change so `HealPublishedPorts` and the ports API exist.

### Node storage model: XFS project quotas (one pool = plan GB)

Each node's container writable layers live on a single XFS filesystem mounted with
`pquota` (project quotas). The plan's GB is a **hard project quota** on the
instance's overlay `upperdir` — the instance's total footprint, including its
Docker data (`/var/lib/docker`). Docker's containerd image store accepts
`--storage-opt size=` and silently ignores it, so the project quota is the cap
that actually holds; `Spec.ValidateCaps()` + `verifyCaps()` fail provisioning if
it cannot be applied.

**The overlay `workdir` must be tagged with the same project as the `upperdir`.**
overlayfs stages copy-up temp files in the `workdir` and then **hard-links** them
into the `upperdir`; XFS refuses hard links across projects (`EXDEV`), which
otherwise breaks every write that touches a lower-layer file — `apt`, `dpkg`,
`pip`, `ls /proc` all fail with "Invalid cross-device link". The agent tags both
(`enforceDiskQuota`), and `validateResourceCaps()` proves enforcement by writing
48 MiB into a 16 MiB-capped directory.

`upperdir=` / `workdir=` are comma-glued inside one mountinfo field — the agent
must split on commas (not only whitespace) or it never sees `workdir` and every
guest breaks `apt` on day one. On agent start, `HealDiskQuotas` re-tags every
running instance so already-provisioned guests recover without a rebuild.

Node requirements: `xfsprogs` installed, the snapshotter store on an XFS mount
with `pquota` (a loop file works: `mkfs.xfs` + `mount -o loop,pquota`), and
`br_netfilter` loaded. systemd's fstab generator strips quota options for the
**root** filesystem — enable them with `rootflags=prjquota` in
`/etc/default/grub` + `update-grub` and reboot.

### Node isolation and confinement

- **Cross-tenant / host isolation** — host-wide iptables invariants in `FORWARD`
  (`docker0→docker0 DROP`) and `INPUT` (`docker0 NEW DROP`). These are **not**
  per-instance rules; the agent re-applies them on a 15 s timer
  (`EnforceNetworkIsolation`) because a daemon restart or firewall reload can
  flush the filter table and silently reopen lateral movement.
- **Per-instance egress** — SMTP/25, link-local metadata (169.254.169.254) and
  the control-plane IP are dropped for `ctstate NEW` from each instance IP.
- **AppArmor** — the embedded `nairacloud-instance` profile is installed to
  `/etc/apparmor.d/nairacloud-instance` so it loads at boot (before Docker
  restarts containers). It allows `mount`/`umount` for nested Docker, and lists
  `/proc{,/**}` + `/sys{,/**}` (the `{,/**}` form covers the directory itself —
  without it `ls /proc` and `ps aux` fail with EACCES).
- **Boot-order recovery** — Docker restarts `unless-stopped` containers before
  the agent loads the AppArmor profile; containers abandoned by that race are
  started again at agent startup (`RecoverStrandedInstances`).

## Nightly MongoDB backup

```bash
mongodump --uri="$DATABASE_URL" --archive | aws s3 cp - s3://nairacloud-backups/mongo/$(date -u +%F).archive
```

Prefer Atlas automated backups in production. Keep copies off both NODE-01 and NODE-02.

## Production Host Infrastructure

The control-plane VPS runs the NairaCloud infrastructure stack (no Docker):

| Layer | Tool | Config |
|-------|------|--------|
| OS | Ubuntu 24.04 LTS | `cat /etc/os-release` |
| Virtualization | Incus 6.0.0 | `deploy/incus/preseed.yaml` (ZFS pool, incusbr0) |
| Storage | ZFS | 20GB refquota per container root disk |
| Firewall | UFW + Fail2Ban | 22/80/443 only (`deploy/ufw/ufw-rules`) |
| IDS / Breakout Detection | Falco 0.45.0 + eBPF | `deploy/falco/falco.yaml`, modern_ebpf |
| Watchdog | Custom bash + systemd | Auto-stops Incus container on CRITICAL (`deploy/systemd/nairacloud-host-watchdog.sh`) |
| Kernel Hardening | AppArmor + unattended-upgrades | Auto security patches |

One-shot host provisioning:

```bash
sudo ./scripts/host-setup.sh
```

See `docs/INFRASTRUCTURE.md` for the full architecture and verification steps.

## Env

See `.env.example`. Production must set `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` or `lax` depending on apex/www split, `COOKIE_DOMAIN`, `CORS_ORIGINS`, Paystack **live** keys, `EMAIL_PROVIDER=resend`, `SENTRY_DSN`.
