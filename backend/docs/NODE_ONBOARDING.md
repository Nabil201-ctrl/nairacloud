# Node Onboarding — Fixes & Known Issues

Runtime notes for `POST /v1/admin/nodes/onboard` (admin only) and the Falco +
watchdog security stack it installs.

Verified end-to-end against node `Main-node-1` (`62.171.155.107`) on 2026-10-11.

For the **Incus secure controlled** path (`runtime: "incus"`), see
[`SECURE_HOST.md`](./SECURE_HOST.md).

---

## How onboarding works

```
POST /v1/admin/nodes/onboard
  body includes optional `allowsContainerization` (bool):
    true  → Docker-capable pool; elevated docker/full profiles still require purpose=dedicated
    false → no-Docker pool. Default false; omitted + purpose=dedicated uses the legacy Docker-pool default.
            Shared Docker-capable nodes can run minimal workloads only. Incus runtime forces false.
  └─ NodeOnboardingService.onboard()   persists the Node row (status PROVISIONING),
                                       queues JOBS.NODE_ONBOARD
  └─ NodeOnboardingProcessor           (worker) SSHes in and runs:
       runtime=docker (default):
         probe → clean host (stop old agent, rm guests) → prereqs → edge helpers (Caddy + UFW 80/443/8443)
         → falco bundle + install.sh → bootstrap image builds → pickAgentPort
         → start agent → health check
       runtime=incus:
         assert Ubuntu 22.04|24.04 → harden.sh (UFW/Fail2Ban/unattended-upgrades)
         → Incus install.sh (ZFS|dir + ubuntu/22.04|24.04) → node-edge helpers
         → falco + watchdog → agent with NAIRACLOUD_RUNTIME=incus → health check
```

### Node-edge helpers (every onboard)

Onboarding uploads `/opt/nairacloud/scripts/node-edge-caddy.sh` and
`/opt/nairacloud/scripts/ensure-swap.sh`, opens UFW **80/443/8443** when UFW is
active, then runs the helper in **idle mode** (`--install-only`). Caddy is
installed, enabled and listening on `:80`/`:443` with a 404 fallback. The node
agent's `HealEdge` loop rewrites the Caddyfile and adds one Host route per
instance on its first tick, so a freshly-onboarded node can host a site without
a manual step. Customer `PublishPort` allocations start at 23000 and do not
compete with the edge.

To repair or bootstrap a node manually:

```bash
# Install + start the idle edge (no tenant routed yet):
/opt/nairacloud/scripts/node-edge-caddy.sh --install-only

# Or pin a default upstream explicitly:
/opt/nairacloud/scripts/node-edge-caddy.sh 172.17.0.3:80

# Or add a DNS-correct named site (catch-all still auto-detects):
/opt/nairacloud/scripts/node-edge-caddy.sh api.example.com 172.17.0.2:3000
```

The agent owns the generated Caddyfile. It Host-routes every running instance,
never picks a winner for the node IP when more than one site exists, and drops
duplicate Host claims instead of letting Caddy reject the whole config. HTTPS
for the node IP uses Caddy's automatic Let's Encrypt **short-lived IP
certificate** (Caddy >= 2.11, TLS-ALPN-01). Custom domains get on-demand TLS
once DNS A/AAAA points here. Only add named sites whose DNS A/AAAA points at
**this** node.

Verify after running it:

```bash
# Multi-tenant: unknown Host is 404; use a site Host.
curl -sS -H 'Host: <hostname>.nairacloud.xyz' http://<node-ip>/   # tenant content
curl -sS -H 'Host: api-<hostname>.nairacloud.xyz' http://<node-ip>/   # second site
curl -sSI http://<node-ip>/                                           # 404
echo | openssl s_client -connect <node-ip>:443 2>/dev/null | openssl x509 -noout -issuer
```

Platform Hosts are `{hostname}.nairacloud.xyz` for the default `web` site and
`{label}-{hostname}.nairacloud.xyz` for other labels. The sslip alias is
**IP-first** (`<ip>.{hostname}.sslip.io`, or `<ip>.{label}-{hostname}.sslip.io`).

### Swap (every onboard)

Onboarding also ensures a **2 GiB `/swapfile`** (idempotent, added to
`/etc/fstab`). 512MB instance plans otherwise OOM instantly on `npm install`,
MySQL, or a build. Manual/older nodes:

```bash
/opt/nairacloud/scripts/ensure-swap.sh        # 2G by default
# or: /opt/nairacloud/scripts/ensure-swap.sh 4G
free -h                                       # Swap: 2.0Gi
```

### Bootstrap images (apt/dpkg overlay heal)

Built tags (`nairacloud/bootstrap:ubuntu-22.04|ubuntu-24.04|debian-12|…`) include:

- `/etc/apt/apt.conf.d/99-nairacloud-overlay` — Pre-Invoke moves `status-old` off
  the overlay before dpkg rotates (avoids EXDEV under containerd `nouserxattr`)
- `/entrypoint.sh` with `heal_dpkg_overlay` on every boot
- No `/var/lib/dpkg/status-old` left in the image layer

After changing the onboard entrypoint/Dockerfile, rebuild tags on the node (or
re-run onboard with `NODE_ONBOARD_BUILD_IMAGES=true`). The agent’s
`HealDpkgOverlay` still repairs running guests that predate the image bake.

**Capacity is never inferred.** The DTO defaults to `DEFAULT_CAPACITY`
(8 CPU / 32768 MB / 500 GB). On a smaller node that silently overwrites real
values — always pass `cpu`, `ramMb`, `storageGb`, `reservedCpu`,
`reservedRamMb`, `reservedStorageGb` explicitly.

**`provider` + `region` are free-form strings from the DTO** (e.g. `manual`,
`probed`). They are only used to write the systemd unit, so values must match
what the node already has or `agentUrl`/`NODE_*` env drift.

---

## Fixed issues

### 1. Falco installer bundle was never in the image

The Dockerfile runner stage copied only `node_modules`, `dist` and the agent
binary. `COPY . .` happens in the **build** stage, so
`apps/node-agent/internal/runtime/falco/` never reached the running image.
`resolveFalcoBundleDir()` threw on every onboard and Falco was silently skipped.

Fixed by copying the bundle into the runner stage.

### 2. Two env flags were no-ops

`NODE_ONBOARD_INSTALL_FALCO` and `NODE_ONBOARD_FALCO_REQUIRED` were missing from
`envSchema`. Zod strips unknown keys, so `ConfigService.get()` fell through to
`process.env` and returned the **string** `"false"`. The guard compares against
the boolean:

```ts
config.get<boolean>('NODE_ONBOARD_INSTALL_FALCO', true) !== false
//                       returns "false" (string)      → true → installs anyway
```

Fixed by declaring both with the same `.transform((v) => v === true || v === 'true')`
pattern used by `NODE_ONBOARD_BUILD_IMAGES`, `COOKIE_SECURE`, `REDIS_TLS`.

**Lesson:** any flag compared with `!== false` / `=== true` must be declared in
`packages/common/src/config/env.ts`, or it silently does nothing.

### 3. All six Falco config readers resolved to nothing

`getFalcoRules/getFalcoConfig/getWatchdogScript/getMfaGateScript/getFalcoService/getWatchdogService`
each used `path.resolve(__dirname, '../../../../../apps/...')`, which does not
resolve under the webpack bundle. Every one silently fell back to a stale
embedded stub — the rules stub is a **single CRITICAL rule**. Observed on a live
node: `nairacloud-rules.yaml` reduced to 8 lines / 1 rule.

Fixed with `readFalcoBundleFile()`, which reads via `resolveFalcoBundleDir()` —
the same resolver `installFalcoSecurity` already used successfully.

### 4. `falco.service` fallback used an invalid flag

The embedded fallback passed `--config=/etc/falco/falco.yaml`. Falco has no
`--config` option, so the unit failed with `Error: Option 'config' does not
exist` and falco could not start at all. Correct flag is `-c`.

### 5. `falco=$VERSION-*` wildcard never matched

`apt-get install -y falco=0.38.0-*` cannot match the plain `0.38.0` build, and
it ran under `mustExec`, so the whole Falco step aborted. Now tries
exact → suffixed → unpinned, mirroring `install.sh`. Verified on-node:
`falco=0.38.0` → 0, `falco=0.38.0-*` → 100, `falco` → 0.

### 6. Agent port drifted on every onboard

`pickAgentPort()` scanned for the first *free* port, but the already-running
agent occupied its own port — so each onboard moved it up one
(8444 → 8443 → 8444) and `agentUrl` drifted, breaking anything pointing at the
old port.

Fixed to reuse the existing port when the listener is our own agent.

Two gotchas found while fixing this:
- `ss` prints the kernel comm name truncated to **15 chars**, so the agent shows
  as `nairacloud-node`, not `nairacloud-node-agent`.
- The unit line is `Environment=AGENT_LISTEN=:PORT` (leading colon).

### 7. DinD instances triggered false breakout alerts

metys-ai (`--cgroupns host`, nested Docker) produced **71 ERROR alerts / 5 min**:

```
Error BREAKOUT: Cgroup manipulation by 5e87299aa75d ... nc-cdab309cbcf76157a6e7153dd
Warning SUSPICIOUS: Interactive shell ... (cmd=runc --root /var/run/docker/runtime-runc/...)
```

The `nairacloud_dind_plumbing` macro existed but was only applied to the CRITICAL
mount rule. Added it to the cgroup and shell rules, and widened the macro itself —
the observed writer was `proc.name=docker` with `proc.pname=containerd-shim`,
while the macro only matched `dockerd` and an exact `containerd`.

Net effect: 0 alerts, quarantine dir empty. metys-ai is **not** a threat; the
rules were firing on legitimate container plumbing.

### 8. Bootstrap image build failure aborted onboarding

A failed image build threw, leaving the node `FAILED` **and** falco stopped.
Bootstrap images are provisioning stock, not a prerequisite for enrolling a
node, so failures now warn and onboarding continues.

### 9. install.sh could leave the node with no runtime security

`install_falco_and_toolchain` stops falco early (to attach the eBPF probe), but
the service is only started at the very end of `main()`. With `set -euo pipefail`
and `fail()` calling `exit 1`, any error in between left falco **stopped until
reboot**, despite being `enabled`.

Fixed with an `EXIT` trap (`ensure_services_up`) that always re-enables and
restarts both units, plus the driver self-test downgraded from fatal to a warning
— a quiet 25s window is legitimate once DinD noise is excluded.

### 10. Bootstrap images failed to build (three separate bugs)

All fixed and verified; all four images now build on-node.

| Image | Error | Cause | Fix |
|---|---|---|---|
| `ubuntu-22.04` / `ubuntu-24.04` | exit **127** | `curl` is not in the stock base image; the Docker-apt `RUN` starts with `curl` | install `ca-certificates curl` before the Docker step |
| `debian-12` | exit **100** | Docker apt repo hardcoded to `linux/ubuntu` | added per-image `dockerRepo` (`ubuntu` \| `debian`) |
| `almalinux-9` | exit **1** | AlmaLinux ships `curl-minimal`, which **conflicts** with full `curl` | install `curl-minimal`, fall back to `curl` |

---

## Known issues / caveats

### `AGENT_HMAC_SECRET` is shared across every node — by design, not a bug

`onboard()` generates a per-node `randomToken(32)`, but the processor discards it
and writes the global env value instead (processor.ts:454, and again at :619):

```ts
// Agents authenticate against the control plane's global AGENT_HMAC_SECRET
// (see AgentHmacGuard) — the node agent calls /internal/nodes/* on the
// control plane, which validates with that same config value.
const agentHmacSecret = this.config.getOrThrow<string>('AGENT_HMAC_SECRET');
```

This is **required** for auth to work in both directions:

| Direction | Signed with | Validated against |
|---|---|---|
| control plane → agent | `node.agentHmacSecret` (decrypted) | agent's local copy |
| agent → control plane (`/internal/nodes/*`) | agent's local copy | `config.AGENT_HMAC_SECRET` (`agent-hmac.guard.ts:21`) |

Switching to a per-node secret would fix the control-plane→agent direction and
**break the agent→control-plane one** — heartbeats and every agent RPC would
start returning 401. The unused `randomToken(32)` in `onboard()` is vestigial
and could be deleted, but nothing more.

Real consequence to plan for: **rotating `AGENT_HMAC_SECRET` requires restarting
the agent on every node**, in the same change. There is no per-node copy to fall
back to.

### The agent port is recorded per-node, not global

`AGENT_PORT` (default 8443) is only the **starting point** for the scan. Each
node records whatever port it lands on in `agentUrl`. Anything hardcoding the
port will drift — read `Node.agentUrl`.

### Falco false-positive tuning is coarse

The DinD exclusions are process-name based (`dockerd`, `runc`, `containerd*`,
`docker`). They suppress legitimate plumbing, but an attacker who pivots
through those same binaries is also suppressed. The CRITICAL mount rule keeps
its own detection, and quarantine still requires a `CRITICAL|ALERT|EMERGENCY`
priority **plus** a `breakout`/`threat` tag — two independent guards.

### Falco is installed by exactly one path

There used to be two installers: an inline one in `installPrereqs`
(`installFalcoWatchdog`) and the bundle-driven `installFalcoSecurity` →
`install.sh`. They overlapped completely and had drifted — the inline copy is
where the `falco=0.38.0-*` bug lived, so it got "fixed" in two places with no
shared source of truth.

`installFalcoWatchdog` is removed. `install.sh` is the single installer: it
installs the package and toolchain, builds the legacy eBPF probe, writes the
config, self-tests the driver, installs the units, and (via the `EXIT` trap)
always leaves the services running. `getFalcoRules()` and friends remain only as
callers of the bundle reader.

### Hand-maintained node config is outside onboarding

Customer PublishPort DNAT is now agent-managed (`HealPublishedPorts`). Legacy
hand-maintained host DNAT for special sites (e.g. Metys) may still exist on a
node as:

- `/opt/nairacloud/metys-dnat-accept.sh` + `/etc/iptables.rules.nairacloud-metys`
- `/etc/network/if-pre-up.d/nairacloud-metys-ports`
- `/etc/caddy/sites/api.metysai.xyz.caddy` for the hostname and its origin port

Onboarding does not reconcile those Metys-specific files. The edge now owns
`:80`/`:443`, so remove any legacy DNAT for those two ports — the agent's
Caddy route is the replacement. Operator-managed names should live in
`/etc/caddy/sites/*.caddy` (the agent preserves their upstream and also adds
the matching HTTP route). Use `node-edge-caddy.sh` + agent PublishPort for new
work.

### Falco loads the stock ruleset alongside the NairaCloud one

`falco.yaml` sets `rules_files: [/etc/falco/falco_rules.yaml (Falco's 25 stock
rules), /opt/nairacloud/falco/nairacloud-rules.yaml (ours, 13)]`. This is
intentional — the local ruleset is layered on top, not replacing the defaults —
but it means ordinary host activity generates warnings. On `Main-node-1` the
stock rules fire on things like `Read sensitive file untrusted` (PAM files during
normal sshd logins) and `Drop and execute new binary in container` for nested
Docker. Expect a steady low-level trickle in `/var/log/falco/falco.log`.

**This is not a quarantine risk.** Only 7 rules can ever trigger a quarantine —
all of them from the NairaCloud ruleset (`Sensitive Mount`, `Ptrace`, `Namespace
Manipulation`, `Kernel Module Load`, `Raw I/O`, `Hardware Device`, `Privileged
Capability Use`); no stock Falco rule carries a quarantine priority *and* a
`breakout`/`threat` tag. On top of that `SECURITY_QUARANTINE_MODE=dry-run`
records and alerts without enforcing.

### falco.log had no logrotate stanza

Falco holds the log fd open (`keep_alive`), so the app never rotates it.
`Main-node-1` reached **200MB / 236k lines** with no `/etc/logrotate.d/falco`
at all, so it would have grown until the disk filled. `install.sh` now installs
a stanza (daily, 50M, keep 7, `copytruncate` — required because renaming would
leave Falco writing to the old inode).

### The driver self-test measures the wrong output

`falco.yaml` sends events to `file_output`, so Falco's stdout counter stays at
`Events detected: 0` even while the driver streams normally. The original
self-test grepped stdout for a non-zero count and therefore could never pass.
It now checks two real signals: that Falco logged `Opening 'syscall' source`
with the BPF probe (it exits non-zero if the probe fails to attach), and that
`/var/log/falco/falco.log` grew during the window.

`install.sh` stops falco to attach the legacy eBPF probe and starts it again.
Releasing the probe makes Falco's own cleanup take processes under cgroups it
was monitoring down with them, which **can stop a running instance**. Nothing
else would restart it: a hand-made instance like `metys-ai` is not managed by
the control plane.

`install.sh` therefore snapshots every `nc-*` container before it touches
falco, and `ensure_services_up` (the `EXIT` trap) starts back any that is no
longer running. It also only *restarts* falco when it is not already active,
avoiding needless churn.

Verified on `Main-node-1`: a deliberately stopped test container was restored,
while `metys-ai` was left alone, and a full onboard left it at `Up 28 hours`
with all four nested services healthy.

---

## Verifying the alert path

The watchdog posts to `POST /internal/nodes/:id/breakouts`, HMAC-signed with
`AGENT_HMAC_SECRET`. This path rots silently — zero alerts means zero
verification. To check it end to end:

```bash
path="/internal/nodes/$NODE_ID/breakouts"
ts=$(date +%s)
payload='{"instanceId":"<id>","rule":"NairaCloud Self-Test Probe","output":"synthetic","priority":"WARNING","timestamp":'"$ts"',"dstIp":""}'
sig=$(printf '%s' "${ts}POST${path}${payload}" | openssl dgst -sha256 -hmac "$AGENT_HMAC_SECRET" -binary | xxd -p -c 256)
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$API$path" \
  -H 'Content-Type: application/json' -H "X-Timestamp: $ts" \
  -H "X-Signature: $sig" -d "$payload"
# 201 + a new SecurityEvent row (instanceId resolved to hostname, userId set)
# a bad signature must return 401
# delete the test row afterwards
```

Confirmed working on 2026-10-11: valid → 201 with the event resolved to
`hostname: metys-ai`; invalid signature → 401.

---

## Rollback

Node snapshot taken before any of this work:
`/root/node-snap-1791735491` (iptables, agent unit, DNAT scripts, Falco stack,
`docker ps`). Restore individual files from `falco-before/` if needed.
### Instance PID namespace (`pid=host`) breaks Falco container attribution

**Symptom:** A customer instance running with `--pid=host` (required for legacy
Docker-in-Docker) appears in Falco events as `container.id=host` /
`container.name=host`. The NairaCloud rules (`nairacloud_instance` macro) match
on `container.name startswith "nc-"` or `container.image.repository contains
"nairacloud"`, so **breakout rules never fire for that instance**.

**Root cause:** Falco's container enrichment (userspace, via Docker socket)
relies on PID namespace isolation. When a container shares the host PID
namespace, all its processes are enriched as `host`. The kernel eBPF probe sees
the syscalls, but the userspace layer cannot map them back to the container.

**Fix for future instances:** Do **not** use `--pid=host`. Modern Docker
(20.10+) runs nested DinD without it if the cgroup v2 hierarchy is prepared
correctly (the instance entrypoint already does this: remounts cgroup rw,
moves init procs, enables subtree_control). Provision instances with their own
PID namespace (the default):

```bash
# Instead of:
docker run -d --pid=host ... nairacloud/instance-image

# Use:
docker run -d ... nairacloud/instance-image
# (default PID namespace = isolated)
```

If the workload absolutely requires host PID visibility, run dockerd in a
**separate sidecar container** and share only that PID namespace:

```bash
# Sidecar: runs dockerd
docker run -d --name dind-sidecar --privileged --pid=host \
  -v /var/run/docker.sock:/var/run/docker.sock \
  docker:dind

# Instance: shares ONLY the sidecar's PID namespace
docker run -d --pid=container:dind-sidecar ... nairacloud/instance-image
```

**Current `metys-ai` instance:** `nc-cdab309cbcf76157a6e7153dd` runs with
`pid=host` and will not be fully monitored by Falco. This is a one-time legacy
deployment; all future instances must avoid `--pid=host`.
