# NairaCloud Instance Security & Capability Profiles

> **TL;DR** — Every instance runs with a **capability profile** (`capSet`) that determines its isolation level. Choose the profile that matches your plan's trust requirements.

---

## Capability Profiles (`capSet`)

| Profile | Plans | Isolation | Use Case |
|---------|-------|-----------|----------|
| **minimal** | Basic / shared | Maximum: read-only rootfs, AppArmor, no-new-privileges, baseline caps only | Untrusted workloads, CI runners, shared hosting; **default on Incus secure nodes** |
| **docker** | Docker / DinD (default) | High: custom seccomp, systempaths=unconfined, cgroupns=host, nested Docker support | Apps needing Docker-in-Docker, build pipelines (**Docker nodes only**) |
| **full** | Dedicated / single-tenant | Privileged: `--privileged`, all caps | KVM/libvirt, kernel modules, full hardware access (**Docker nodes only**) |

Secure controlled hosts (`Node.runtime=incus`) use Incus system containers with
ZFS/dir disk quotas, UFW+Fail2Ban, unattended-upgrades, and the shared
Falco/watchdog stack. See [`SECURE_HOST.md`](./SECURE_HOST.md).

---

## Per-Profile Security Details

### `minimal` — Maximum Isolation (Shared Plans)

```
--read-only                          # Root filesystem immutable
--security-opt apparmor=nairacloud-instance  # Custom AppArmor profile
--security-opt no-new-privileges    # Prevents privilege escalation
--cap-drop ALL
--cap-add CHOWN,DAC_OVERRIDE,FOWNER,FSETID,KILL,SETGID,SETUID,SETPCAP,NET_BIND_SERVICE,NET_RAW,SYS_CHROOT,MKNOD,AUDIT_WRITE
--pids-limit 1024
--memory <plan-ram>
--cpus <plan-cpu>
--mount type=tmpfs,destination=/tmp
--mount type=tmpfs,destination=/dev/shm
--mount type=tmpfs,destination=/run
--mount type=tmpfs,destination=/var/run
--device /dev/null:/dev/null:rw
--device /dev/zero:/dev/zero:rw
--device /dev/random:/dev/random:rw
--device /dev/urandom:/dev/urandom:rw
```

**Restrictions:**
- Root filesystem **read-only** — all state in volumes/tmpfs
- AppArmor profile blocks: `/sys/** w`, `/proc/** w`, `/boot/** w`, `/root/** w`, mount/umount/ptrace/syslog
- No `CAP_SYS_ADMIN`, `CAP_NET_ADMIN`, `CAP_SYS_PTRACE`, `CAP_SETFCAP`
- No Docker daemon access (no DinD)

**Best for:** Untrusted customer code, CI/CD runners, shared multi-tenant workloads.

---

### `docker` — Docker-in-Docker (Default for App Plans)

```
--security-opt apparmor=unconfined
--cap-drop ALL
--cap-add CHOWN,DAC_OVERRIDE,FOWNER,FSETID,KILL,SETGID,SETUID,SETPCAP,NET_BIND_SERVICE,NET_RAW,SYS_CHROOT,MKNOD,AUDIT_WRITE
--cap-add NET_ADMIN,SYS_ADMIN,DAC_READ_SEARCH,MKNOD,SETFCAP
--pids-limit 1024
--memory <plan-ram>
--cpus <plan-cpu>
--mount type=tmpfs,destination=/tmp
--mount type=tmpfs,destination=/dev/shm
--mount type=tmpfs,destination=/run
--mount type=tmpfs,destination=/var/run
--device /dev/null:/dev/null:rw
--device /dev/zero:/dev/zero:rw
--device /dev/random:/dev/random:rw
--device /dev/urandom:/dev/urandom:rw
--security-opt seccomp=/var/lib/nairacloud/seccomp-docker.json
--security-opt systempaths=unconfined
--cgroupns host
```

**Allowances:**
- Full Docker daemon inside instance (DinD)
- `CAP_SYS_ADMIN` for nested mount/clone
- `CAP_NET_ADMIN` for bridge/network management
- `systempaths=unconfined` for `/proc/keys` (session keyring)
- `cgroupns=host` for cgroup v2 controller delegation

**Best for:** Application hosting, CI/CD with Docker, any workload needing `docker` CLI inside the instance.

---

### `full` — Privileged (Dedicated Plans Only)

```
--privileged
```

**Allowances:**
- All capabilities
- Access to `/dev/kvm`, `/dev/dri`, `/dev/vfio` (if present)
- Kernel module loading
- Full hardware access

**Best for:** KVM/libvirt, GPU workloads, kernel development, single-tenant dedicated hardware.

---

## Network Security (All Profiles)

| Control | Implementation |
|---------|----------------|
| **Per-instance firewall** | iptables chain `NAIRACLOUD-<instanceId>` in FORWARD, scoped to instance public IP |
| **Egress deny** | SMTP (25), cloud metadata (169.254.169.254), control plane IP blocked |
| **Inter-instance isolation** | `docker0 → docker0` FORWARD DROP (no lateral movement) |
| **DNAT only** | Host ports DNAT to instance ports; no bridge-to-bridge routing |
| **Routed IPs** (plans with public IP) | `ip route add <publicIp>/32 via <privateIp>` + per-instance iptables chain |

---

## Disk Isolation (All Plans)

Each instance gets a **dedicated ext4 disk image** (sized to plan's `storageGb`):

```
Host: /var/lib/nairacloud/disks/<instanceId>.img  (sparse, loop-mounted)
Container: bind-mounted at /var/lib/docker
```

- Instance sees only its allocated GB (e.g., 10 GB) — not the host's 100+ GB disk
- Disk image survives rebuild/restart; destroyed on instance delete
- No quota enforcement needed — physical limit enforced by image size

---

## Instance Identity (Stable Across Rebuild/Migration)

| Property | Source |
|----------|--------|
| **Instance ID** | `cuid` (non-enumerable): `c<timestamp><random>` |
| **Public IP** | Allocated from IPAM pool at provision; stable across rebuild |
| **Private IP** | 10.20.0.x on node's data network |
| **SSH port** | Published host port (auto-allocated if 0) |
| **Service ports** | Published via plan `portMappings` or rebuild |

---

## Plan Selection Guide

| Need | Plan CapSet | Network Mode |
|------|-------------|--------------|
| Simple worker, no Docker | `minimal` | shared |
| App with Docker Compose | `docker` | shared |
| App with public IP + Docker | `docker` | routed |
| Build pipeline / DinD | `docker` | shared/routed |
| VM / KVM / GPU | `full` | routed |
| Full hardware access | `full` | routed |

---

## Verifying Your Instance's Profile

```bash
# Inside instance
cat /run/nairacloud/credentials.conf
# Shows: NAIRACLOUD_CAP_SET=docker
```

Or from dashboard/API: check instance's `capSet` field.

---

## Security Notes for Customers

- **SMTP (port 25) is blocked** — use your provider's SMTP relay (port 587/465).
- **Cloud metadata (169.254.169.254) is blocked** — no IMDS access.
- **Control plane IP is blocked** — instance cannot reach platform APIs directly.
- **Root filesystem is read-only** (minimal) or writable (docker/full) — persistent data **must** go in volumes or `/var/lib/docker`.
- **SSH is keys-only** — root password set only for break-glass console access.
- **Egress to control plane is restricted** — use platform DNS for service discovery.