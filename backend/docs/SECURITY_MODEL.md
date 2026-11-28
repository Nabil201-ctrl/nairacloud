# NairaCloud Instance Security & Capability Profiles

> **TL;DR** — Every instance runs with a **capability profile** (`capSet`) that determines its isolation level. Choose the profile that matches your plan's trust requirements.

---

## Capability Profiles (`capSet`)

| Profile | Plans | Isolation | Use Case |
|---------|-------|-----------|----------|
| **minimal** | Basic / shared | Maximum: AppArmor, no-new-privileges, baseline caps only, `/proc/sys` read-only | Untrusted workloads, CI runners, shared hosting; **default for all plans** |
| **docker** | Docker / DinD (opt-in) | High: custom seccomp, systempaths=unconfined, cgroupns=host, nested Docker support | Apps needing Docker-in-Docker, build pipelines (**Docker nodes only**) |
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
--cap-add CHOWN,DAC_OVERRIDE,FOWNER,FSETID,KILL,SETGID,SETUID,SETPCAP,NET_BIND_SERVICE,SYS_CHROOT,MKNOD,AUDIT_WRITE
--pids-limit 1024
--memory <plan-ram>
--memory-swap <plan-ram>+2Gi+2Gi         # 2GiB swap budget on top of sold RAM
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
- Root filesystem **writable** (the entrypoint writes `/root/.ssh`, `/etc/ssh`,
  `/etc/docker`, `/etc/shadow`); isolation comes from the capability set,
  AppArmor, seccomp and the iptables policy — not a read-only root
- AppArmor profile blocks: `/sys/** w`, `/proc/sys/** w`, `/boot/** w`,
  ptrace (cross-process), syslog; **allows** mount/umount for nested Docker
- No `CAP_SYS_ADMIN`, `CAP_NET_ADMIN`, `CAP_SYS_PTRACE`, `CAP_SETFCAP`,
  `CAP_NET_RAW` (raw sockets are an audit surface; DinD still gets `NET_RAW`
  via the `docker` profile)
- `CAP_MKNOD` **is** granted: containerd overlay with `nouserxattr` creates
  whiteouts as char devices; without MKNOD, `unlink()` of image-layer files
  (e.g. `/var/lib/dpkg/status-old`) fails with EXDEV and apt exits 2
- No Docker daemon access (no DinD)
- `/proc/sys` is remounted read-only from the host after start

**Best for:** Untrusted customer code, CI/CD runners, shared multi-tenant workloads.

---

### `docker` — Docker-in-Docker (Opt-in, Dedicated Nodes Only)

```
--security-opt apparmor=unconfined
--cap-drop ALL
--cap-add CHOWN,DAC_OVERRIDE,FOWNER,FSETID,KILL,SETGID,SETUID,SETPCAP,NET_BIND_SERVICE,SYS_CHROOT,MKNOD,AUDIT_WRITE
--cap-add NET_ADMIN,SYS_ADMIN,SETFCAP,NET_RAW
--pids-limit 1024
--memory <plan-ram>
--memory-swap <plan-ram>+2Gi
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

**Restrictions:**
- **Dedicated (single-tenant) nodes only** — `SYS_ADMIN`/`NET_ADMIN` are escape
  and spoofing surfaces. The agent requires the node's explicit
  `NAIRACLOUD_DEDICATED=true` setting before allowing this profile; the
  `NAIRACLOUD_ALLOWS_CONTAINERIZATION` feature flag alone never authorizes
  elevated capabilities. The agent clamps the profile to `minimal` on every
  shared node, even when it belongs to the Docker/DinD pool.
- `CAP_DAC_READ_SEARCH` is **not** granted (it bypasses file read/search
  permission checks and nested dockerd does not need it).
- `/proc/sys` is remounted read-only at boot (see network/host hardening).

**Best for:** Application hosting, CI/CD with Docker, any workload needing `docker` CLI inside the instance — on its own dedicated node.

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
| **Public HTTP(S)** | One Caddy edge per node on `:80`/`:443`; Host selects an instance **site** (label + origin port); unknown Hosts return 404 |
| **Per-instance firewall** | iptables chain `NAIRACLOUD-<instanceId>` in FORWARD, scoped to the instance's traffic |
| **Egress deny** | SMTP (25), cloud metadata (169.254.169.254), control plane IP blocked |
| **Inter-instance isolation** | `docker0 → docker0` FORWARD DROP — no lateral movement, including via published-port DNAT. Host-wide invariant, re-applied on a 15 s timer so a filter-table flush cannot silently reopen it |
| **Host isolation** | `docker0 → host` INPUT DROP (NEW only) — an instance cannot reach host SSH/HTTP/HTTPS or the agent |
| **DNAT only** | Host ports DNAT to instance ports; no bridge-to-bridge routing. Customer port allocations start at 23000; ports 80/443 belong to the edge |
| **Custom domains** | Attached to a site (`routeLabel`) after DNS points at the node; platform-managed `.sslip.io`/`.nairacloud.xyz` names cannot be attached as customer domains |

---

## Disk Isolation (All Plans)

Each instance's writable layer is capped by a **hard XFS project quota** on the
node's single storage pool — the plan's `storageGb` is the instance's total
footprint, including its Docker data:

```
Host:    /var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/<n>/fs   (upperdir)
         /var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/<n>/work  (workdir)
         both tagged with the same XFS project ID, hard limit = plan storageGb
Container: writable layer (incl. /var/lib/docker) lives inside that quota
```

- The instance sees only its allocated GB — not the host's full disk
- Docker's containerd image store accepts `--storage-opt size=` and silently
  ignores it, so the project quota is the cap that actually holds; provisioning
  fails closed if it cannot be applied
- The **workdir must share the upperdir's project ID**: overlayfs hard-links
  copy-up temp files from the workdir into the upperdir, and XFS refuses
  cross-project hard links (`EXDEV`) — without this, `apt`/`dpkg`/`pip` fail
  with "Invalid cross-device link". mountinfo glues `upperdir=`/`workdir=` into
  one comma-separated field; the agent must split on commas. `HealDiskQuotas`
  on agent start repairs already-running guests.
- A second EXDEV path hits `dpkg` status rotation under containerd overlay with
  `nouserxattr`: unlink of an *image-layer* `status-old` cannot create a
  whiteout. Bootstrap images and the guest entrypoint install
  `/etc/apt/apt.conf.d/99-nairacloud-overlay`; the agent’s `HealDpkgOverlay`
  re-applies the same heal on start. Minimal instances also get `CAP_MKNOD` so
  overlay whiteouts can be created.
- Quota is kernel-enforced and survives rebuild/restart; the image layers stay
  shared on the pool (only the writable layer is capped)

---

## Instance Identity (Stable Across Rebuild/Migration)

| Property | Source |
|----------|--------|
| **Instance ID** | `cuid` (non-enumerable): `c<timestamp><random>` |
| **Public IPv4** | The node's IP; shared by instances on that node |
| **Private IP** | 10.20.0.x on the node's data network |
| **SSH port** | Unique published host port (auto-allocated if 0) |
| **Website host** | `{hostname}.nairacloud.xyz` for the default `web` site, `{label}-{hostname}.nairacloud.xyz` for others (+ sslip alias); up to 10 sites per instance |
| **Website origin port** | Per-site in-guest port the edge proxies (default `web` → 80) |
| **Service ports** | Published via plan `portMappings` or rebuild |

---

## Plan Selection Guide

| Need | Plan CapSet |
|------|-------------|
| Simple worker, no Docker | `minimal` |
| Static site or single binary | `minimal` |
| App with Docker Compose | `docker` |
| Build pipeline / DinD | `docker` (dedicated node) |
| VM / KVM / GPU | `full` (dedicated node) |
| Full hardware access | `full` (dedicated node) |

---

## Verifying Your Instance's Profile

```bash
# Inside instance
cat /run/nairacloud/credentials.conf   # never contains ROOT_PASSWORD
# Shows: NAIRACLOUD_CAP_SET=docker
```

Or from dashboard/API: check instance's `capSet` field.

---

## Security Notes for Customers

- **SMTP (port 25) is blocked** — use your provider's SMTP relay (port 587/465).
- **Cloud metadata (169.254.169.254) is blocked** — no IMDS access.
- **Control plane IP is blocked** — instance cannot reach platform APIs directly.
- **The root filesystem is writable but capability-restricted (minimal)** — persistent data **must** still go in volumes or `/var/lib/docker`; Docker/full add the nested-Docker capabilities described above.
- **SSH is keys-only by default** — root password is set only for break-glass
  console access. Passwords are **random per instance** (`randomPassword()`),
  stored as `rootPasswordEnc` (`v1.` AES-GCM). Never reuse a template password
  across tenants.
- **Agent `:8443`** (or the port in `Node.agentUrl`) is the host control plane
  (HMAC). It is not a tenant service; firewall it to the control plane if you
  do not want it on the public internet.
- **Egress to control plane is restricted** — use platform DNS for service discovery.