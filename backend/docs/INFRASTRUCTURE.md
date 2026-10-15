# NairaCloud Infrastructure — Host Hardening & Virtualization Stack

This document describes the production host infrastructure for NairaCloud,
replacing the legacy Docker-based deployment with an Incus container
virtualization layer, host-level IDS (Falco + eBPF), and a CRITICAL-event
watchdog that auto-stops containers.

## Stack Summary

| Layer | Tool | Purpose |
|-------|------|---------|
| OS | Ubuntu 24.04 LTS | Supported LTS (not 25.10 beta) |
| Virtualization | Incus (LXD fork) | 1GB/1vCPU/20GB containers per workload |
| Storage | ZFS pool | Copy-on-write, snapshots, refquota enforcement |
| Firewall | UFW | Only 22/SSH, 80/HTTP, 443/HTTPS open |
| Intrusion Prevention | Fail2Ban | SSH brute-force protection |
| Breakout Detection | Falco + eBPF | Host IDS, syscall-level monitoring |
| Watchdog | Custom bash + systemd | Auto-stops Incus container on CRITICAL Falco event |
| Kernel Hardening | AppArmor + unattended-upgrades | Mandatory access control + auto security patches |

## Host Verification (vmi3538589.contaboserver.net, 169.58.248.177)

All components below are installed and active on the control-plane VPS.

```bash
# OS
cat /etc/os-release          # Ubuntu 24.04.5 LTS

# Firewall — only 22, 80, 443 open externally
ufw status verbose

# Fail2Ban — SSH jail active
fail2ban-client status

# Incus — ZFS storage + incusbr0 network
incus storage list
incus network list
incus profile list default

# Falco + watchdog (host IDS)
systemctl status falco
systemctl status nairacloud-watchdog

# AppArmor + unattended-upgrades
aa-status
systemctl is-enabled unattended-upgrades

# Docker removed (no more Docker on the host)
which docker  # not found
```

## 1. OS — Ubuntu 24.04 LTS

Already running. Do not upgrade to 25.10 (beta, unsuitable for public-facing hosts).

## 2. Virtualization — Incus

Incus 6.0.0 is installed from apt. A ZFS storage pool (`default`) backs all
containers. Each container gets a 20GB root disk with refquota enforcement.

```bash
# Initialize Incus (preseeded)
incus admin init --preseed < deploy/incus/preseed.yaml

# Launch a 1GB/1vCPU/20GB container
incus launch images:ubuntu/24.04 <name> \
  -c limits.memory=1GB \
  -c limits.cpu=1

# List containers
incus list
```

### Incus preseed config

See `deploy/incus/preseed.yaml`. It creates:
- Storage pool `default` (ZFS, loop-backed)
- Network `incusbr0` (10.100.100.1/24, NAT, managed DNS)
- Profile `default` (eth0 → incusbr0, root disk 20GB on ZFS)

## 3. Storage — ZFS pool

ZFS is used instead of `dir` for copy-on-write snapshots, refquota limits, and
better integrity on the 20GB container disk limit.

```bash
incus storage info default
incus storage set default volume.zfs.use_refquota true
```

## 4. Firewall — UFW + Fail2Ban

UFW is configured with a deny-all-incoming default, allowing only 22/SSH,
80/HTTP, 443/HTTPS, plus traffic on the Incus bridge (`incusbr0`) and loopback.

```bash
ufw status verbose
# 22/tcp, 80/tcp, 443/tcp — ALLOW IN (Anywhere)
# incusbr0, lo — ALLOW IN/OUT
# everything else — DENY
```

Fail2Ban protects SSH with a 1-hour ban after 5 failures in 10 minutes.

```bash
fail2ban-client status sshd
```

See `deploy/ufw/ufw-rules` and `deploy/fail2ban/jail.local`.

## 5. Breakout Detection — Falco + eBPF (Host IDS)

Falco 0.45.0 runs with the `modern_ebpf` engine (BTF + BPF JIT, no legacy
probe needed on kernel 6.8). It uses the NairaCloud ruleset from
`apps/node-agent/internal/runtime/falco/nairacloud-rules.yaml` and writes JSON
events to `/var/log/falco/falco.log`.

```bash
systemctl status falco
tail -f /var/log/falco/falco.log
```

Falco config: `deploy/falco/falco.yaml` (host copy of the node-agent bundle).
Rules: `deploy/falco/nairacloud-rules.yaml`.

### Logrotate

Falco holds its log fd open (`keep_alive`); `/etc/logrotate.d/falco` uses
`copytruncate` so rotation doesn't break the writer.

## 6. Watchdog — Auto-stop Incus container on CRITICAL Falco event

The host watchdog (`/opt/nairacloud/falco/watchdog.sh`) tails `falco.log` and,
on any CRITICAL/ALERT/EMERGENCY event tagged `breakout` or `threat`, stops the
implicated Incus container and posts an HMAC-signed alert to the control plane
at `POST /internal/nodes/:nodeId/breakouts`.

```bash
systemctl status nairacloud-watchdog
journalctl -u nairacloud-watchdog -f
```

### How it works

1. Falco writes JSON lines to `/var/log/falco/falco.log` (file_output, keep_alive)
2. Watchdog tails that file with `tail -F`
3. On a CRITICAL+ breakout/threat event:
   - Resolves the Incus container by name (`nc-<instanceId>`) or config key
   - Stops the container (`incus stop --force`)
   - Records quarantine metadata to `/var/lib/nairacloud/quarantine/`
   - Sends an HMAC-signed alert to the control plane

### Dedup

Events are deduplicated per (instance, rule, priority) with a 60s window to
avoid alert storms.

## 7. Kernel Hardening — AppArmor + unattended-upgrades

- **AppArmor**: already loaded with 118 profiles (24 in enforce mode). Incus
  containers inherit AppArmor confinement.
- **unattended-upgrades**: enabled — `APT::Periodic::Unattended-Upgrade "1"` —
  automatically installs security patches.

```bash
aa-status
systemctl is-enabled unattended-upgrades
```

## 8. No More Docker

Docker (CE, CLI, plugins) has been purged from the host. Container runtime is
provided solely by Incus. The legacy `docker-compose.yml` remains for local
developer reference only; production deploys via Incus containers.

## Files Added/Modified

| File | Purpose |
|------|---------|
| `deploy/incus/preseed.yaml` | Incus init preseed (ZFS pool, incusbr0, default profile) |
| `deploy/ufw/ufw-rules` | UFW ruleset (22/80/443 only) |
| `deploy/fail2ban/jail.local` | Fail2Ban SSH jail config |
| `deploy/falco/falco.yaml` | Host Falco config (modern_ebpf) |
| `deploy/falco/nairacloud-rules.yaml` | NairaCloud breakout rules |
| `deploy/falco/logrotate.conf` | Falco logrotate (copytruncate) |
| `deploy/systemd/nairacloud-falco.service` | Host Falco systemd unit |
| `deploy/systemd/nairacloud-watchdog.service` | Host watchdog systemd unit |
| `deploy/systemd/nairacloud-host-watchdog.sh` | Host watchdog script |
| `scripts/host-setup.sh` | One-shot host provisioning script |
| `docs/INFRASTRUCTURE.md` | This document |

## Control-Plane Endpoint Used by Watchdog

The watchdog posts alerts to:

```
POST /internal/nodes/:nodeId/breakouts
Headers: X-Timestamp, X-Signature (HMAC-SHA256)
Body:    { instanceId, rule, output, priority, timestamp, dstIp }
```

Validated by `AgentHmacGuard` using `AGENT_HMAC_SECRET`. A bad signature
returns 401.
