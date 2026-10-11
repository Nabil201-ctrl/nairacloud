# Node Onboarding — Fixes & Known Issues

Runtime notes for `POST /v1/admin/nodes/onboard` (admin only) and the Falco +
watchdog security stack it installs.

Verified end-to-end against node `Main-node-1` (`62.171.155.107`) on 2026-10-11.

---

## How onboarding works

```
POST /v1/admin/nodes/onboard
  └─ NodeOnboardingService.onboard()   persists the Node row (status PROVISIONING),
                                       queues JOBS.NODE_ONBOARD
  └─ NodeOnboardingProcessor           (worker) SSHes in and runs:
       probe → prereqs (docker, falco pkg) → falco bundle + install.sh
       → bootstrap image builds → pickAgentPort → start agent → health check
```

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

### `AGENT_HMAC_SECRET` is shared across every node

`onboard()` generates a per-node `randomToken(32)`, but the processor
**discards it**:

```ts
const agentHmacSecret = this.config.getOrThrow<string>('AGENT_HMAC_SECRET'); // processor.ts:420
// ...later overwrites the node row with it:
agentHmacSecret: aes256GcmEncrypt(agentHmacSecret, encKey),                  // processor.ts:573
```

So the encrypted per-node secret always decrypts back to the global env value.
Consequences:

- Rotating `AGENT_HMAC_SECRET` breaks every node's agent at once; there is no
  per-node copy to fall back to.
- `retryOnboard()` reuses the stored credential, so it keeps working.

Fixing this means threading the random secret from `onboard()` into the
processor instead of reading the env var.

### The agent port is recorded per-node, not global

`AGENT_PORT` (default 8443) is only the **starting point** for the scan. Each
node records whatever port it lands on in `agentUrl`. Anything hardcoding the
port — including `backend/docs/ARCHITECTURE.md`, which still says 8444 — will
drift. Read `Node.agentUrl`.

### Falco false-positive tuning is coarse

The DinD exclusions are process-name based (`dockerd`, `runc`, `containerd*`,
`docker`). They suppress legitimate plumbing, but an attacker who pivots
through those same binaries is also suppressed. The CRITICAL mount rule keeps
its own detection, and quarantine still requires a `CRITICAL|ALERT|EMERGENCY`
priority **plus** a `breakout`/`threat` tag — two independent guards.

### `installFalcoWatchdog` and `install.sh` both install Falco

`installFalcoWatchdog` (inside `installPrereqs`) installs the package; then
`installFalcoSecurity` uploads the bundle and runs `install.sh`, which installs
it again. Redundant but harmless — `install.sh` is the authoritative path and
carries the fallback chain.

### Hand-maintained node config is outside onboarding

On `Main-node-1` the operator additionally maintains, by hand:

- `/opt/nairacloud/metys-dnat-accept.sh` + `/etc/iptables.rules.nairacloud-metys`
- `/etc/network/if-pre-up.d/nairacloud-metys-ports`

Onboarding does not create or reconcile these. A node relying on host DNAT for
customer-facing ports must keep them outside the control plane.

---

## Rollback

Node snapshot taken before any of this work:
`/root/node-snap-1791735491` (iptables, agent unit, DNAT scripts, Falco stack,
`docker ps`). Restore individual files from `falco-before/` if needed.