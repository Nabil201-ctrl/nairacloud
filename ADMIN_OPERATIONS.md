# NairaCloud Admin Operations Manual

The complete operator guide for the NairaCloud control plane: how to sign in, what every dashboard
page does, how to respond to a security incident, how to contain a host in the cluster and decide its
fate, and the exact commands for everything the UI does (so you can work when the UI cannot).

> Audience: `ADMIN` role operators. Every action in here is real and maps to a route in
> `backend/packages/domain/src/admin/admin.controller.ts`.

---

## 0. Table of contents

1. [Sign in and authenticate](#1-sign-in-and-authenticate)
2. [Dashboard map](#2-dashboard-map)
3. [Reading the control plane](#3-reading-the-control-plane)
4. [Incident response](#4-incident-response)
5. [Containment and "fate" decisions](#5-containment-and-fate-decisions)
6. [Clusters — what actually exists](#6-clusters--what-actually-exists)
7. [Safety rails: what actions do NOT do](#7-safety-rails-what-actions-do-not-do)
8. [Runbooks (copy‑paste)](#8-runbooks-copy-paste)
9. [Audit, evidence and retention](#9-audit-evidence-and-retention)
10. [Known defects and gaps](#10-known-defects-and-gaps)
11. [API reference appendix](#11-api-reference-appendix)

---

## 1. Sign in and authenticate

### 1.1 Dashboard

| | |
| --- | --- |
| App source | `frontend/apps/admin` (Next.js 14 App Router) |
| Local run | `cd frontend && npm run dev:admin` → <http://localhost:3003> |
| Preview (skip auth) | `npm run dev:preview --workspace=@nairacloud/admin` (`NC_DEV_BYPASS=1`) |
| Production URL | whatever `NEXT_PUBLIC_ADMIN_URL` points at (example: `https://admin.nairacloud.xyz`) |
| Backend | `https://api.nairacloud.xyz` (`/v1`) |
| Prod build | `cd frontend && npm run build` |

The dashboard is not served from the control-plane host; it is a separate Next.js deployment that calls
`api.nairacloud.xyz`. Sessions are httpOnly cookies (`nc_access`, `nc_refresh`) plus a readable CSRF
cookie (`nc_csrf`); `middleware.ts` gates every route except `/login`.

### 1.2 The role gate

- `AdminController` is decorated `@Roles('ADMIN')` + `@MfaRequired()`. Every `/v1/admin/*` route
  therefore requires a JWT session whose user has `role === "ADMIN"`.
- The login page additionally fails closed: if `user.role !== "ADMIN"` it logs the session out and
  refuses entry.
- **MFA:** `@MfaRequired()` rejects JWT sessions where `mfa !== true`. On login the token is issued with
  `mfa: !twoFactorEnabled`, so an admin **with TOTP enabled** must call `POST /v1/auth/mfa/challenge`
  to swap the session for an MFA-verified one.
  - Current admin accounts (`support@nairacloud.xyz`, `abubakar.nabil.210@gmail.com`) both have
    `twoFactorEnabled: false`, so login alone is sufficient today.
  - ⚠️ The dashboard login page does **not** implement the TOTP challenge step. If you enrol 2FA on an
    admin account, the dashboard will load but every admin API call will fail with `MFA_REQUIRED`.
    Enrol 2FA and use the API flow below, or patch the login page first. (See §10.)

### 1.3 Logging in from the shell (the reliable path)

```bash
API=https://api.nairacloud.xyz/v1
JAR=/tmp/opencode/nc-admin.txt

# 1) login (sets nc_access / nc_refresh / nc_csrf in the jar)
curl -s -c "$JAR" -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"support@nairacloud.xyz","password":"<password>"}' | head -c 300

# 2) (only if the account has TOTP) complete the challenge
# curl -s -b "$JAR" -c "$JAR" -X POST "$API/auth/mfa/challenge" \
#   -H 'Content-Type: application/json' -d '{"token":"123456"}'

# 3) capture the CSRF token; every mutating call needs it as a header
CSRF=$(awk '$6=="nc_csrf"{print $7}' "$JAR")

# 4) read something
curl -s -b "$JAR" "$API/admin/overview" | head -c 300

# 5) mutate something
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
  -X POST "$API/admin/security-events/<id>/resolve"
```

Responses are wrapped: `{ "success": true, "data": ... }` or `{ "success": false, "error": {...} }`.
`GET` needs no CSRF header; `POST/PATCH/DELETE` do.

---

## 2. Dashboard map

Sidebar groups come from `components/admin-shell.tsx`.

### Overview
| Page | URL | What it is |
| --- | --- | --- |
| Dashboard | `/` | Command centre: platform counters, revenue 24h, node rack summary |
| Orders | `/orders` | Provisioning orders in flight (`CREATING` / `WAITLISTED`) |

### Infrastructure
| Page | URL | What it is |
| --- | --- | --- |
| Nodes Hub | `/nodes` | Every compute host, capacity, status; onboard/probe wizard |
| Node detail | `/nodes/[id]` | One host: capacity, instances, agent version, lifecycle actions |
| Instances | `/instances` | Every customer instance (fleet-wide) |
| Instance detail | `/instances/[id]` | One instance: spec, node, status, logs; suspend/resume/move |
| Plan Matrix | `/plans` | Sellable plans (CPU/RAM/disk/₦ price) |
| Agent Releases | `/agent-releases` | Uploaded node-agent binaries; activate & roll forward |

### Commercial
| Page | URL | What it is |
| --- | --- | --- |
| Customers | `/customers` | Customer accounts + instance counts |
| Customer detail | `/customers/[id]` | One customer: instances, subscriptions, payments, wallet |
| Wallet Ledger | `/transactions` | Wallet ledger across all customers |
| Paystack Stream | `/payments` | Payments and retry-verification |

### System & SecOps
| Page | URL | What it is |
| --- | --- | --- |
| Usage Metrics | `/usage` | Cluster-wide CPU/RAM trends, saturation |
| Incidents | `/incidents` | Public status-page incidents (create/update) |
| Abuse Queue | `/abuse` | AUP enforcement cases (sustained-CPU detections) |
| **Quarantine** | `/quarantine` | **Security events: container quarantines + egress breaches** |
| Audit Trail | `/audit-logs` | Every mutating admin action, who and when |
| Admin Docs | `/docs` | Short in-app operator runbooks |
| Global Settings | `/settings` | Maintenance mode, RAM headroom, reservation buffer, banners |

The three pages that matter during an incident are **Quarantine**, **Abuse Queue**, and **Nodes Hub**.

---

## 3. Reading the control plane

### 3.1 Dashboard counters (`GET /v1/admin/overview`)

Redis-cached (~30 s). Returns:

| Field | Meaning |
| --- | --- |
| `users` | `ACTIVE` (non-suspended, non-terminated) accounts |
| `instances` | live instances (not deleted) |
| `running` | instances in `RUNNING` |
| `pendingOrders` | instances in `CREATING` or `WAITLISTED` — work the worker still owes |
| `nodes[]` | per host: `status`, `allocatedRamMb`, `totalRamMb`, `usedRamMb` (last heartbeat) |
| `revenue24hNgn`, `payments24h` | successful Paystack volume in the last 24 h |

### 3.2 Capacity math on a node

A node sells capacity by **reservation**, not by live usage:

- `totalCpu / totalRamMb / totalStorageGb` — what the host physically has.
- `allocatedCpu / allocatedRamMb / allocatedStorageGb` — what the scheduler has handed out.
- **sellable headroom = total − allocated** (minus the cluster RAM safety headroom in Global Settings).
- `usedRamMb` in `lastHeartbeatMeta` is *observed* usage from the agent heartbeat — useful for spotting
  a host whose real load exceeds what we sold, but it is not the sell number.
- `deadCapacity = isPrivate && allowlistSize === 0` — a private node with an empty allowlist can never be
  scheduled onto. It is not "reserved", it is **dead**. See §5.3.

### 3.3 Node statuses

| Status | Meaning | Sells new capacity? |
| --- | --- | --- |
| `ONLINE` | healthy, heartbeating | yes (if public/allowlisted) |
| `DEGRADED` | stale heartbeat but recently alive | not preferred |
| `OFFLINE` | no heartbeat > 5 min (watchdog) | no; owners notified, node snapshotted to S3 |
| `DRAINING` | admin took it out of rotation | **no** |
| `MAINTENANCE` | admin declared planned work | **no** |

---

## 4. Incident response

### 4.1 The two kinds of security event

`SecurityEvent.kind` is either `quarantine` or `egress_breach`. They are not the same severity.

| | `quarantine` | `egress_breach` |
| --- | --- | --- |
| Source | Falco rule in the **breakout** class (CRITICAL/ALERT/EMERGENCY) on the node | egress monitor: a container tried to reach a destination iptables denies |
| Meaning | the container did something a container should never do (kernel exploit, `mount`, `unshare`, ptrace of host, write to `/proc/sys`, …) | outbound connection blocked; often benign (DNS/telemetry), sometimes C2/exfil |
| Enforcement (mode = `enforce`) | instance is **killed and suspended**, data moved to `$QUARANTINE_DIR`, owner notified, 2‑day appeal window | **recorded + alerted only**. Never auto-suspends. |
| Priority | `CRITICAL…EMERGENCY` | rule priority from the egress iptables log |
| Dashboard badge | red `QUARANTINED` (or amber `QUARANTINE · DRY-RUN`) | amber `EGRESS BREACH` |

### 4.2 How containment happens (the pipeline)

```text
Falco event on host
    └─► node watchdog (nairacloud-watchdog.service)
          ├─ filter: priority in {CRITICAL,ALERT,EMERGENCY} AND breakout/threat tag
          ├─ quarantine_mode(): HMAC GET /internal/nodes/:id/security-mode  →  {"quarantineMode":"enforce"|"dry-run"}
          │     (fail-safe: unreachable control plane ⇒ dry-run; cached 60s)
          └─ if enforce:
                docker kill <container>
                iptables  FORWARD/INPUT drop for the container IP
                move container data → $QUARANTINE_DIR
            POST /internal/nodes/:id/breakouts   (HMAC-signed)
                └─► control plane NodesService.ingestBreakouts
                      ├─ SecurityEvent  (kind=quarantine | egress_breach, status=OPEN, dryRun?)
                      ├─ admin alert  (alerts.admin 'instance.egress_breach')
                      ├─ customer notification (quarantine only)
                      ├─ appealDeadline = now + 2 days (quarantine only)
                      └─ if enforce && kind==quarantine: InstanceStatus = SUSPENDED
```

The two enforcement switches:

| Where | Variable | Values |
| --- | --- | --- |
| Control plane (`backend/.env`) | `SECURITY_QUARANTINE_MODE` | `enforce` (**current**), `dry-run` |
| Node unit env | `NAIRACLOUD_APPARMOR_MODE` | `enforce` (default), `complain`, `off` |

`GET /internal/nodes/:id/security-mode` is HMAC-only (the agent signs it); it is **not** a human route.

### 4.3 Reading a `SecurityEvent`

| Field | Meaning |
| --- | --- |
| `kind` | `quarantine` \| `egress_breach` |
| `status` | `OPEN` → `RESOLVED` (by operator or by the appeal sweep) |
| `rule` | Falco rule name (quarantine) |
| `priority` | `CRITICAL`…`EMERGENCY` |
| `instanceId`, `instanceHostname` | who did it |
| `nodeId`, `nodeName` | where |
| `output` | raw Falco line (the forensic evidence) |
| `containerIp`, `dstIp`, `dstPort` | network target for egress breaches (`dstPort 0` = any port) |
| `dryRun` | true ⇒ detected, **not** enforced, owner not notified, instance not suspended |
| `enforcedAt` | when the kill actually happened |
| `appealDeadline` | `occurredAt + 2 days` (quarantine); the hard close date |
| `occurredAt`, `resolvedAt`, `resolvedBy` | timeline + operator |

### 4.4 Triage runbook — a quarantine fired

```bash
API=https://api.nairacloud.xyz/v1; JAR=/tmp/opencode/nc-admin.txt

# 1) what is open right now?
curl -s -b "$JAR" "$API/admin/security-events?status=OPEN&limit=100" \
  | python3 -m json.tool | head -80
#    summary.open / summary.quarantined / summary.dryRun give the live counters

# 2) pull one event's evidence
curl -s -b "$JAR" "$API/admin/security-events?kind=quarantine&limit=20" | python3 -m json.tool

# 3) confirm the instance is actually suspended and inspect it
curl -s -b "$JAR" "$API/admin/instances/<instanceId>" | python3 -m json.tool

# 4) look at the host
curl -s -b "$JAR" "$API/admin/nodes/<nodeId>" | python3 -m json.tool
```

Decision table:

| Evidence | Verdict | Action |
| --- | --- | --- |
| Real escape attempt (`mount`, `unshare`, kernel write, `ptrace` of host) on a paying instance | true positive | leave suspended, notify customer, wait for appeal window or terminate via §5.5 |
| Detection was our own tooling / the customer's legitimate workload | false positive | `POST /admin/security-events/:id/resolve`, then `POST /admin/instances/:id/resume`, then tune the rule (§4.9) |
| `dryRun: true` | nothing happened yet | treat as a signal; tune or let the sweep close it |
| `egress_breach` only | usually benign | verify destination, resolve; escalate to quarantine-level action only if the destination is a known C2/hostile |

Close a case:

```bash
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" \
  -X POST "$API/admin/security-events/<eventId>/resolve"
```

### 4.5 The appeal window (do not skip this)

- A quarantine sets `appealDeadline = occurredAt + 2 days`.
- A repeatable job (`sweepExpiredQuarantines`, every 6 h) closes any `OPEN` quarantine whose deadline
  has passed: `status = RESOLVED`, `resolvedBy = "system"`.
- It is a **hard deadline**. Per the suspension notice, **no refunds** are issued after it. If a customer
  appeals inside the window, you resolve by hand (`/security-events/:id/resolve`) and reinstate with
  `POST /admin/instances/:id/resume`.
- `egress_breach` events have **no** appeal deadline and are never auto-closed.

### 4.6 Abuse queue (AUP enforcement, not security)

Separate from Quarantine. Driven by usage telemetry, not Falco.

- **Detection:** an instance averaging **≥ 90 % CPU** over a **10-minute** window with **≥ 3 samples**
  gets one `AbuseCase` (`reason: sustained_max_cpu`) plus an admin alert. Already-open cases are not
  re-flagged. It is **never auto-suspended** — it waits for a human.
- **Resolve:**

  ```bash
  curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
    -X POST "$API/admin/abuse-queue/<caseId>/resolve" \
    -d '{"status":"RESOLVED","action":"none"}'
  ```

  `status`: `RESOLVED` | `DISMISSED` (defaults to `RESOLVED` when omitted). `action`: `none` |
  `suspendInstance` | `suspendAccount` | `terminateAccount`.
  - `suspendInstance` → instance `SUSPENDED` **and container stopped** (this one really stops it).
  - `suspendAccount` → account `SUSPENDED`, all its instances stopped.
  - `terminateAccount` → account `TERMINATED`; a sweep deletes its instances after **14 days**
    (`sweepTerminations`).
  - The customer always gets an AUP notice so they can appeal.

### 4.7 Incidents (status page)

`GET/POST /v1/admin/incidents` and `PATCH /v1/admin/incidents/:id`. Body:
`{ title, component, status, message? }`. These are the public status-page records, not security events.
Use them for customer-visible outages ("Lagos region degraded"), use Quarantine for security.

### 4.8 Node is OFFLINE

When the watchdog sees no heartbeat for > 5 min it sets the node `OFFLINE`, notifies every customer with
a live guest, and ships a triage snapshot (instances + tied users + node metadata, zipped) to S3 via
`exportNodeOfflineBackup`. Runbook:

1. `GET /v1/admin/nodes/:id` — confirm `OFFLINE` and last heartbeat.
2. Check the host on site (SSH, `systemctl status nairacloud-agent`, `docker ps`).
3. If the agent is wedged: `POST /v1/admin/nodes/:id/restart-agent`.
4. If the host is gone for good: keep the S3 snapshot, then `DELETE /v1/admin/nodes/:id` (§5.2).

### 4.9 Tuning false positives

Detection config lives in the repo, and both knobs affect the fleet:

- **Falco rules:** `backend/apps/node-agent/internal/runtime/falco/nairacloud-rules.yaml`. Rule classes:
  the six **quarantining** rules (CRITICAL + `breakout` tag) vs the **alert-only** rules (e.g.
  "Sensitive Mount", which is deliberately alert-only with a benign-tool filter).
- **AppArmor profile:** `backend/apps/node-agent/internal/runtime/apparmor/instance-profile`. Applies to
  **new** instances only (a container's profile is fixed at creation).

If a rule is firing on legitimate workloads, downgrade it to alert-only rather than turning enforcement
off. Changing either file requires rebuilding + re-releasing the agent (§8.2).

---

## 5. Containment and "fate" decisions

### 5.1 The decision matrix

| Situation | Contain the **instance** | Contain the **host** |
| --- | --- | --- |
| Suspected miner / sustained CPU | `suspendInstance` via abuse queue | — |
| Container breakout (true positive) | already killed + `SUSPENDED`; `resume` on appeal | — |
| Compromised customer account | abuse `suspendAccount` | — |
| Repeated abuse, unrecoverable | abuse `terminateAccount` (14‑day sweep) | — |
| Host needs patching / hardware repair | — | `maintenance` |
| Host must stop selling but keep customers running | — | `drain` |
| Host is leaving the fleet | — | `unboard` (`DELETE`) |
| Host is reserved for one tenant | — | `toggle-private` + allowlist / `purpose` |

### 5.2 Host lifecycle — the full set of fate decisions

| Action | Route | What it does | Fleet effect |
| --- | --- | --- | --- |
| Probe | `POST /admin/nodes/probe` | SSH in, detect CPU/RAM/disk/OS/arch, ping | none |
| Onboard | `POST /admin/nodes/onboard` | install Docker + agent, build bootstrap images, put node online | node starts selling |
| **Drain** | `POST /admin/nodes/:id/drain` | status → `DRAINING` | **stops new sales**; running instances untouched, still billable |
| **Maintenance** | `POST /admin/nodes/:id/maintenance` | status → `MAINTENANCE` | same as drain, different label/intent |
| Restart agent | `POST /admin/nodes/:id/restart-agent` | stream a stored release to the host; agent binary‑swaps **in place**, rolls back on failure | agent PID preserved; **instances never restart** |
| Retry onboard | `POST /admin/nodes/:id/retry-onboard` | re‑queue SSH onboarding using stored credentials | repairs a half‑onboarded host |
| Reconcile containers | `POST /admin/nodes/:id/reconcile-containers` | ask the agent to enumerate live containers and raise `allocated_*` to cover them | stops the scheduler double‑selling capacity the control plane never created |
| Go private | `POST /admin/nodes/:id/toggle-private` | flips `isPrivate` | excluded from automatic provisioning |
| Set allowlist | `POST /admin/nodes/:id/private-allowlist` | `{ emails: [...] }` — which users may be scheduled onto a private node | also forces `isPrivate = true`; unknown emails → 404 |
| Set purpose | `PATCH /admin/nodes/:id/purpose` | `{ purpose: "public"\|"partner"\|"private"\|"dedicated" }` | anything but `public` also forces `isPrivate = true` |
| Set Docker pool | `PATCH /admin/nodes/:id/containerization` | `{ allowsContainerization: true\|false }` | Enables Docker-capable runtime; elevated DinD profiles still require `purpose=dedicated`; re-syncs agent when flipped |
| **Unboard** | `DELETE /admin/nodes/:id` | **permanently remove** the node; refuses if it has active instances; exports a backup snapshot first | node gone from the control plane |

**Key rule:** provisioning has **no manual-assign path**. An instance lands on a node only through the
scheduler. So the *only* ways to place instances on a private node are (a) put the customer on the
allowlist, or (b) make the node public again.

Example — take a host out of rotation for kernel patching:

```bash
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -X POST "$API/admin/nodes/<nodeId>/drain"
# ... patch, reboot, verify agent ...
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -X POST "$API/admin/nodes/<nodeId>/maintenance"
# when the host is healthy again, bringing it back is an onboard/reconcile action
```

### 5.3 Private / dead capacity

- `isPrivate = true` and **empty** allowlist ⇒ `deadCapacity: true`: nobody can ever be scheduled onto it.
  This is intentional ("reserved" is a lie; it's dead) and the UI surfaces it in red.
- `purpose` controls administrative tenancy classification. `dedicated` is an explicit assertion
  that the host is single-customer and is required for elevated `docker`/`full` profiles. The scheduler
  still keys off `isPrivate` and the allowlist for private placement; setting `partner` or `private`
  alone does not select a customer's node.
- `allowsContainerization` is a **runtime capability/pool flag, not a tenancy boundary**. `docker` and
  `full` profiles (which grant `SYS_ADMIN`/`NET_ADMIN` or `--privileged`) are eligible only on nodes
  with `purpose=dedicated` **and** Docker-pool support enabled. Shared Docker-pool nodes run only
  `minimal` workloads. Set the pool flag at onboard or via `PATCH /admin/nodes/:id/containerization`.
  Incus nodes stay no-Docker.

### 5.4 Per-instance fate from the Instances page

| Action | Route | What it does |
| --- | --- | --- |
| View | `GET /admin/instances/:id` | spec, node, status, owner |
| Suspend | `POST /admin/instances/:id/suspend` | sets status `SUSPENDED` |
| Resume | `POST /admin/instances/:id/resume` | sets status `STOPPED`; customer can start it |
| Move | `POST /admin/instances/:id/move` | releases capacity on the old node, reserves on `targetNodeId`, repoints `nodeId` |
| Logs | `GET /admin/instances/:id/logs` | last 100 audit entries touching that instance |
| Destroy | `DELETE /admin/instances/:id` | queues container, volume and route teardown on the owning node; **irreversible** |

⚠️ **Admin suspend is a status flag, not a stop.** `POST /admin/instances/:id/suspend` only writes
`status: SUSPENDED`; unlike the abuse path it does **not** call the provider to stop the container. For
real containment use the abuse-queue action (§4.6) or `move` the instance off the host.

⚠️ **Move is not a live migration.** It only re‑reserves capacity and repoints the node id; the running
container stays on the old host. Treat it as a placement correction, not a migration.

### 5.5 Customer-level fate

| Action | Route | Effect |
| --- | --- | --- |
| Suspend | `POST /admin/customers/:id/suspend` | account suspended |
| Terminate | `POST /admin/customers/:id/terminate` | account `TERMINATED`, `terminatedAt` set; instances destroyed by the 14‑day sweep |
| Wallet | `GET /admin/customers/:id/wallet`, `GET /admin/wallet-transactions` | balances and ledger |
| Retry verify | `POST /admin/wallet-transactions/:reference/retry-verify`, `POST /admin/payments/:reference/retry-verification` | re‑run Paystack verification when a webhook was missed |

---

## 6. Clusters — what actually exists

**There is no per‑tenant "cluster" object in NairaCloud.** For completeness:

- No `Cluster` model, no clusters controller, no `/v1/clusters` route, no Clusters UI page. Verified by
  grep across `backend/packages` and `frontend/apps/admin`.
- The MongoDB `Cluster` collection exists but is **empty (0 documents)** and vestigial from the parked
  `prd-v2` line. It can be dropped.
- "Cluster" in this product's vocabulary means **the fleet of compute hosts** (the cluster control
  plane). The Settings page's "Cluster Maintenance Mode" and "Cluster RAM Safety Headroom" are
  fleet‑wide switches, and the Usage page's "Cluster Saturation" is the fleet aggregate.

So "check the cluster and quarantine it and determine its fate" maps to the **host** operations in §5.2:

| Intent | Do this |
| --- | --- |
| Check the cluster | `GET /v1/admin/overview`, `GET /v1/admin/nodes`, `GET /v1/admin/usage/aggregate`; Dashboard + Nodes Hub + Usage Metrics pages |
| Quarantine a host (stop selling, keep running) | `POST /v1/admin/nodes/:id/drain` |
| Quarantine a host for repair | `POST /v1/admin/nodes/:id/maintenance` |
| Determine a host's fate — sell again | onboard/retry-onboard; clear drain by re‑onboarding |
| Determine a host's fate — reserved for one tenant | `toggle-private` (+ allowlist) or `purpose` |
| Determine a host's fate — retire it | unboard only after its instances are gone; a backup snapshot is written first |

If what you actually want is a **customer‑facing cluster product** (a group of instances sold as one
unit, with its own quarantine), that does not exist yet and would be a new feature — say the word and I
will scope it.

---

## 7. Safety rails: what actions do NOT do

| You might think… | Reality |
| --- | --- |
| "Admin suspend stops the container" | No — it only sets status. Use abuse→`suspendInstance` for a real stop. |
| "Move migrates the VM" | No — capacity re‑reservation + pointer change only. Live migrate is post‑MVP. |
| "Restart agent restarts my instances" | No — the agent re‑execs in place; containers are untouched. |
| "Unboard cleans up instances" | No — it refuses while active instances exist. Drain or migrate first. |
| "Private node = reserved for later" | An empty private allowlist is **dead capacity**, unschedulable forever. |
| "purpose=partner routes partner traffic" | No — `purpose` is a label; `isPrivate` + allowlist drive scheduling. |
| "Dry‑run quarantine suspended them" | No — `dryRun: true` means nothing was killed and nobody was notified. |
| "egress_breach will eventually suspend" | No — egress breaches are record‑and‑alert only, by design. |
| "AppArmor change applies live" | No — the profile is bound at container creation; only new instances inherit changes. |

---

## 8. Runbooks (copy‑paste)

### 8.1 Onboard a new host

```bash
# probe first (no changes) — only `ip` is required
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
  -X POST "$API/admin/nodes/probe" -d '{"ip":"<ip>","sshUser":"root","sshPassword":"<pw>"}'

# then onboard — name, provider, region and ip are REQUIRED
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
  -X POST "$API/admin/nodes/onboard" -d '{
    "name":"contabo-eu-02",
    "provider":"contabo",
    "region":"eu-01",
    "runtime":"docker",
    "ip":"<ip>",
    "sshUser":"root",
    "sshPassword":"<pw>"
  }'
# optional onboard extras: cpu, ramMb, storageGb, reservedCpu, reservedRamMb,
# reservedStorageGb, buildImages, sellPlan (the sell slice), purpose, commandLog
# verify it landed and reconcile capacity against whatever is already running
curl -s -b "$JAR" "$API/admin/nodes" | python3 -m json.tool
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -X POST "$API/admin/nodes/<nodeId>/reconcile-containers"
```

### 8.2 Roll the node agent forward

```bash
# list / upload / activate a release
curl -s -b "$JAR" "$API/admin/agent-releases" | python3 -m json.tool
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" \
  -F 'file=@backend/apps/node-agent/bin/node-agent' -F 'version=0.2.4' -F 'sha256=<sha>' \
  -X POST "$API/admin/agent-releases"
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -X POST "$API/admin/agent-releases/<id>/activate"
# roll one node (or omit releaseId to roll the active release)
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
  -X POST "$API/admin/nodes/<nodeId>/restart-agent" -d '{"releaseId":"<id>"}'
```

### 8.3 Investigate an alert

```bash
curl -s -b "$JAR" "$API/admin/security-events?status=OPEN&limit=100" | python3 -m json.tool
curl -s -b "$JAR" "$API/admin/abuse-queue?limit=50" | python3 -m json.tool
curl -s -b "$JAR" "$API/admin/nodes/<nodeId>" | python3 -m json.tool
curl -s -b "$JAR" "$API/admin/instances/<instanceId>/logs" | python3 -m json.tool
curl -s -b "$JAR" "$API/admin/audit-logs?limit=50" | python3 -m json.tool
```

### 8.4 Contain a suspected miner

```bash
# 1) find the case
curl -s -b "$JAR" "$API/admin/abuse-queue?limit=50" | python3 -m json.tool
# 2) stop the instance for real
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
  -X POST "$API/admin/abuse-queue/<caseId>/resolve" \
  -d '{"status":"RESOLVED","action":"suspendInstance"}'
```

### 8.5 Emergency: stop selling on a host right now

```bash
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -X POST "$API/admin/nodes/<nodeId>/drain"
```

### 8.6 Retire a host

```bash
curl -s -b "$JAR" "$API/admin/nodes/<nodeId>" | python3 -m json.tool   # confirm 0 active instances
curl -s -b "$JAR" -H "x-csrf-token: $CSRF" -H 'Content-Type: application/json' \
  -X DELETE "$API/admin/nodes/<nodeId>" -d '{"notes":"retired 2026-10-18, disk failure"}'
```

---

## 9. Audit, evidence and retention

- **Every mutating admin route is audited** (`@Audit({ action, resource })`) into `AuditLog`:
  `node.drain`, `node.unboard`, `instance.suspend`, `security.resolve`, `abuse.resolve`,
  `settings.update`, … with actor id, timestamp and params. Read it at `/audit-logs` or
  `GET /v1/admin/audit-logs?resource=Node&userId=…`.
- **`SecurityEvent`** is the forensic record: Falco `output` verbatim, actor, host, target, timestamps,
  enforce/dry‑run flag, appeal deadline. Never delete an event to "clean up"; resolve it so the history
  survives.
- **Support exports:** unboarding a node triggers `exportService.exportNodeForSupport(id)`; an OFFLINE
  node triggers `exportNodeOfflineBackup`. Both write a snapshot (instances + tied users + node metadata)
  so triage is possible even if the agent is unreachable.
- **Wallet/payment history** is append‑only (`WalletTransaction`, `Payment`); retry endpoints re‑run
  verification, they do not fabricate ledger entries.

---

## 10. Defect log

Verified against the code at the time of writing. Rows 1–3 were fixed on `main` on 2026‑10‑18; rows 7–12 on 2026‑10‑19.

| # | Defect | Impact | Status |
| --- | --- | --- | --- |
| 1 | Abuse Queue "Dismiss / Mark Resolved" posted `{}` but `AbuseResolveDto.status` was required | resolve always 400ed from the UI — the AUP workflow was unusable in-browser | **Fixed** — `status` is now optional and defaults to `RESOLVED`; the page also sends it explicitly |
| 2 | `DELETE /v1/admin/instances/:id` did not exist although the UI called it | "destroy instance" in the admin UI 404ed | **Fixed** — route added, queues the standard teardown job |
| 3 | `PartnersController` (`/v1/admin/partners*`) had no `@Roles('ADMIN')` / `@MfaRequired()` | any authenticated JWT (e.g. a customer session) could list/create/deactivate partners and regenerate partner tokens — **privilege escalation** | **Fixed** — controller now role-gated; verified a CUSTOMER token gets 403 |
| 4 | Admin login page does not implement the TOTP challenge | enrolling 2FA on an admin account breaks the dashboard (`MFA_REQUIRED` on every admin call) | open — add a challenge step, or keep admin 2FA off until then |
| 5 | Empty vestigial `Cluster` collection in Mongo | confusion only | open — drop the collection |
| 6 | `GET /v1/admin/usage/aggregate` returns only `{ samples }` while the Usage page renders capacity bars | the Usage page reads other sources for the charts | open — low; align the endpoint with the page |
| 7 | The guest sshd config written by the instance entrypoint shipped `ClientAliveInterval 60` + `ClientAliveCountMax 3` | sshd disconnected any SSH session that went quiet for **~180 s**, so customers were "logged out" of their instance a few minutes after connecting — the single most-reported VPS complaint | **Fixed** (2026‑10‑19) — the window is now 60 unanswered probes (~1 h) in the guest entrypoint, and the agent normalizes it on **every** instance start (0.2.4) so old images/snapshots self-heal; all live instances patched in place. sshd also runs with `-e` now, so auth/timeout events finally appear in `docker logs` |
| 8 | `falco.service` and `nairacloud-watchdog.service` declared `ReadWritePaths=/run/falco` / `/run/nairacloud` while nothing recreated those directories | `/run` is a tmpfs, so both units died on every boot with `status=226/NAMESPACE` and restart-looped forever (restart counters in the thousands). Breakout detection and auto-quarantine were **never actually running** on any node since each boot | **Fixed** (2026‑10‑19) — `RuntimeDirectory=` added to both units, in the shipped bundle **and** the onboarding fallback templates; live units patched on every node and both services started (0 restarts). Orphaned copies on the control-plane host (no Docker, not a node) were patched then disabled |
| 9 | Instances all share the `docker0` bridge and the only cross-tenant control was `FORWARD -i docker0 -o docker0 -j DROP` — which `br_netfilter` was never loading, and the host's `docker-proxy` published every instance port on `0.0.0.0` | **Cross-tenant reachability**: instance `172.17.0.3` opened TCP to a *different customer's* instance (`172.17.0.2:22`) two ways — directly over the bridge (bridged frames skip iptables entirely without `br_netfilter`), and through the host's published port (`host:2200x`). One tenant could attack/SSH another tenant's box | **Fixed** (2026‑10‑19) — agent now loads **and persists** `br_netfilter` + `net.bridge.bridge-nf-call-iptables=1` (modules-load.d + sysctl.d, effective before Docker starts) and adds `INPUT -i docker0 --ctstate NEW DROP` so instances cannot initiate connections to the host at all. Verified live on both nodes: peer TCP blocked, host-port blocked, internet and published SSH unaffected |
| 10 | Every instance was created with `CAP_SYS_ADMIN` + `CAP_NET_ADMIN` (+ custom seccomp allowing `mount`/`unshare`/`setns`/`bpf`, `systempaths=unconfined`, host cgroupns) *on shared, multi-tenant nodes*, and `full` (`--privileged`) was selectable anywhere. Plan/instance `capSet` also **defaulted to `docker`** and the agent failed *open* to `docker` on an unknown value | A tenant on a shared kernel could mount, `setns`, load eBPF, spoof L2/L3 and had a much wider container-escape surface; a typo'd cap profile silently granted `SYS_ADMIN` rather than denying it | **Fixed** (2026‑10‑19) — default profile is now **`minimal`** everywhere (plan schema, instance store, provisioning, scheduler, agent); the agent **fails closed** to `minimal` on an unknown profile; `docker`/`full` are **clamped to `minimal` on non-dedicated nodes** and the scheduler pins such plans to `purpose=dedicated` nodes only; `CAP_DAC_READ_SEARCH` dropped from both the DinD cap set and the AppArmor profile; `/proc/sys` remounted read-only inside instances; hardened AppArmor profile now actually applied to instances |
| 11 | `backend/scripts/host-setup.sh` hardcoded a default `AGENT_HMAC_SECRET` — and that default **was the live node↔control-plane secret**; the same value also sits in `main`'s **git history** (`8bb1026`), in a repo published to GitHub | Anyone who can read the repo can sign `X-Timestamp`/`X-Signature` and impersonate a node against `/internal/*`: register a rogue node, inject fake breakout/quarantine events (getting customers suspended), and read node security mode | **Fixed** (2026‑10‑19) — secret **rotated** to a fresh 64‑hex value everywhere it is used (control‑plane `.env`; both nodes' agent unit, `agent.env` and `watchdog.env`; the per‑node AES‑GCM `Node.agentHmacSecret`). Old value now rejected (verified `401` on both nodes, new value `200`). The hardcoded default is gone (required variable). **The old value is permanently compromised via public history — make the repo private and/or rewrite history** |
| 12 | `NAIRACLOUD_MFA_SECRET` defaulted to `JBSWY3DPEHPK3PXP` (a widely published example TOTP seed, hardcoded in five files) and that **was** the live value on every node; the onboarding *fallback* units additionally used `ExecStopPre=`, which is not a systemd directive | The "MFA required to stop the IDS" control was cosmetic — anyone could generate a stop token — and on fallback‑installed nodes the MFA gate never ran at all | **Fixed** (2026‑10‑19) — live seeds rotated to per‑node random base32; the hardcoded defaults are gone (the installer now generates a random per‑node seed, and `mfa-gate.sh` fails closed when unset); the fallback units now mirror the shipped bundle (`EnvironmentFile=` + `ExecStop=`) |

> **Known false positives in auto-quarantine (read before complaining about a suspended instance).**
> `SECURITY_QUARANTINE_MODE=enforce` is live. The `NairaCloud Namespace Manipulation` rule matches a plain
> `unshare` (CRITICAL) — which is exactly what a headless browser sandbox (Playwright/Puppeteer/Chrome),
> `bwrap`/`flatpak`/`snap`, `podman`/`buildah` or `systemd-nspawn` do — and `NairaCloud Ptrace Detected`
> matches ordinary `strace`/`gdb`. Measured on 2026‑10‑19: `unshare -U true` *inside an instance* produced a
> CRITICAL event and the watchdog quarantined that instance within seconds. If customers are being suspended
> for legitimate sandboxing/debugging, downgrade those two rules to `ERROR` (alert-only) the same way
> `NairaCloud Sensitive Mount Detected` already is — the genuinely escape-only signals
> (kernel module load, `/dev/mem`, KVM/GPU devices, raw I/O) keep enforcing quarantine.

> **Docker-in-Docker requires a dedicated node.** `allowsContainerization: true` only marks Docker-pool
> support; it does not prove single tenancy. The scheduler places `docker`/`full` plans only on nodes
> with `purpose=dedicated` and Docker-pool support enabled. Shared Docker-pool nodes can run `minimal`
> workloads but cannot receive elevated profiles. Existing *running* instances keep their current caps
> until they are safely recreated or migrated.

---

## 11. API reference appendix

Base: `https://api.nairacloud.xyz/v1` · every route below is `@Roles('ADMIN')` + `@MfaRequired()` except
where noted.

### Overview & nodes
| Method | Path |
| --- | --- |
| GET | `/admin/overview` |
| GET | `/admin/nodes` · `/admin/nodes/:id` |
| POST | `/admin/nodes/probe` · `/admin/nodes/onboard` |
| POST | `/admin/nodes/:id/drain` · `/admin/nodes/:id/maintenance` |
| POST | `/admin/nodes/:id/restart-agent` · `/admin/nodes/:id/retry-onboard` |
| POST | `/admin/nodes/:id/reconcile-containers` |
| POST | `/admin/nodes/:id/toggle-private` · `/admin/nodes/:id/private-allowlist` |
| PATCH | `/admin/nodes/:id/purpose` |
| PATCH | `/admin/nodes/:id/containerization` |
| DELETE | `/admin/nodes/:id` |

### Agent releases
| Method | Path |
| --- | --- |
| GET/POST | `/admin/agent-releases` |
| POST | `/admin/agent-releases/:id/activate` |
| DELETE | `/admin/agent-releases/:id` |

### Instances & orders
| Method | Path |
| --- | --- |
| GET | `/admin/instances` · `/admin/instances/:id` · `/admin/instances/:id/logs` |
| POST | `/admin/instances/:id/suspend` · `/admin/instances/:id/resume` · `/admin/instances/:id/move` |
| DELETE | `/admin/instances/:id` |
| GET | `/admin/orders` |

### Commercial
| Method | Path |
| --- | --- |
| GET | `/admin/customers` · `/admin/customers/:id` · `/admin/customers/:id/wallet` |
| POST | `/admin/customers/:id/suspend` · `/admin/customers/:id/terminate` |
| GET | `/admin/wallet-transactions` |
| POST | `/admin/wallet-transactions/:reference/retry-verify` |
| GET/POST | `/admin/plans` · PATCH `/admin/plans/:id` |
| GET | `/admin/payments` · POST `/admin/payments/:reference/retry-verification` |
| GET | `/admin/subscriptions` |

### System & SecOps
| Method | Path |
| --- | --- |
| GET | `/admin/usage/aggregate` |
| GET/POST | `/admin/incidents` · PATCH `/admin/incidents/:id` |
| GET | `/admin/abuse-queue` · POST `/admin/abuse-queue/:id/resolve` |
| GET | `/admin/security-events` · POST `/admin/security-events/:id/resolve` |
| GET | `/admin/audit-logs` |
| GET/PATCH | `/admin/settings` |
| POST/GET | `/admin/cs-agent-keys` · DELETE `/admin/cs-agent-keys/:id` |

### Partner program (see defect #3)
| Method | Path |
| --- | --- |
| GET | `/admin/partners/:id/instances` · `/admin/partners/:id/usage` · `/admin/partners/:id/invoices` · `/admin/partners/:id/logs` |
| POST | `/admin/partners/:id/invoice` |
| GET/POST | `/admin/partners` |
| PATCH/DELETE | `/admin/partners/:id` |
| POST | `/admin/partners/:id/activate` · `/admin/partners/:id/deactivate` · `/admin/partners/:id/regenerate-token` |

### Internal (node agents only — HMAC signed, no `v1` prefix, not for humans)
| Method | Path |
| --- | --- |
| POST | `/internal/nodes/register` · `/internal/nodes/:id/heartbeat` · `/internal/nodes/:id/metrics` |
| GET | `/internal/agent-releases/:id/binary` |
| POST | `/internal/jobs/:jobId/ack` · `complete` · `fail` |
| GET | `/internal/nodes/:id/security-mode` |
| POST | `/internal/nodes/:id/breakouts` |
