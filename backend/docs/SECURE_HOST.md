# Secure Controlled Hosting (Incus nodes)

Opt-in compute profile for nodes that slice a rented VPS into plan-sized system
containers with a hardened host baseline. Existing Docker / DinD nodes are
unchanged. Set `runtime: "incus"` on `POST /v1/admin/nodes/onboard`.

## Stack

| Service | Tool | Why |
| --- | --- | --- |
| OS | Ubuntu 22.04 / 24.04 LTS | Do not use 25.10 beta for public nodes |
| Virtualization | Incus (LXD successor) | Plan-sized system containers (CPU / RAM / disk from the plan) |
| Storage | ZFS preferred, else dir (+ LVM thin advanced) | `incus storage create default zfs` enforces per-instance disk size |
| Firewall | UFW + Fail2Ban | Only 22, 80, 443 (+ agent port) open |
| Breakout detection | Falco + eBPF | Existing IDS; quarantine on CRITICAL |
| Watchdog | `nairacloud-watchdog` + systemd | Auto-stops the instance on CRITICAL |
| Kernel hardening | AppArmor + unattended-upgrades | Auto security patches |

## Compatibility

| | Docker node | Incus node |
| --- | --- | --- |
| Host OS | Any supported today | Ubuntu 22.04 / 24.04 only |
| Guest images | ubuntu-22.04, ubuntu-24.04, debian-12, almalinux-9 | ubuntu-22.04, ubuntu-24.04 only |
| `capSet: minimal` | Yes | Yes (default secure path) |
| `capSet: docker` (DinD) | Yes | No — scheduler skips Incus nodes |
| `capSet: full` | Yes | No — dedicated/privileged stays on Docker |

Plan sizes stay free-form (`cpu`, `ramMb`, `storageGb`). A 1 vCPU / 1 GB /
20 GB slice is one packing option, not the only plan.

## Onboard flow (`runtime=incus`)

```
assert Ubuntu 22.04|24.04
→ installHostHardening (UFW 22/80/443, Fail2Ban, unattended-upgrades)
→ installIncusStack (Incus + ZFS|dir pool + pull ubuntu/22.04 + ubuntu/24.04)
→ install agent with NAIRACLOUD_RUNTIME=incus
→ install Falco + watchdog (shared with Docker nodes)
→ open agent port in UFW
```

Write `/var/lib/nairacloud/runtime` = `incus` so the watchdog knows how to stop
instances without guessing.

## Operator checklist

- [ ] Host is Ubuntu 22.04 or 24.04 LTS (not 25.x)
- [ ] Onboard with `"runtime": "incus"`
- [ ] `ufw status` shows 22 / 80 / 443 (+ agent port) only
- [ ] `systemctl is-active fail2ban unattended-upgrades falco nairacloud-watchdog`
- [ ] `incus storage list` shows a `default` pool (zfs preferred)
- [ ] `cat /var/lib/nairacloud/runtime` → `incus`
- [ ] Agent health: `curl -k https://127.0.0.1:<agentPort>/agent/v1/health`

## Related docs

- [`NODE_ONBOARDING.md`](./NODE_ONBOARDING.md) — Falco/watchdog install details
- [`SECURITY_MODEL.md`](./SECURITY_MODEL.md) — capSet profiles
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — control plane ↔ node-agent
- [`AGENT.md`](./AGENT.md) — agent RPCs
