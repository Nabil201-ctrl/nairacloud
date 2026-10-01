# Architecture

NairaCloud MVP runs on two upstream hosts (InterServer NODE-01, Contabo NODE-02) with a container runtime. The control plane never talks to Docker or libvirt. It talks to `ProviderAdapter`.

```
SPA ──HTTPS+cookies──► apps/api (NestJS)
                         │ enqueue
                         ▼
                      Redis/BullMQ ──► apps/worker
                         │ publish nc:ws
                         ▼
                   apps/ws-gateway ──► SPA /ws

worker/api ──HMAC/mTLS──► apps/node-agent (Go) on each node
                              ├── docker run/stop/rm
                              └── self-update: AgentRelease binary → sha256 verify → self-check
                                  → in-place re-exec (same PID, containers untouched) → rollback
                                  if no healthy heartbeat within the swap timeout
```

## Packages

| Package                     | Responsibility                                                         |
| --------------------------- | ---------------------------------------------------------------------- |
| `packages/mongoose`         | Mongo schemas, models, enums (`User`, `Instance`, `Plan`, `Node`, ...) |
| `packages/common`           | DTOs, guards, env, crypto, error envelope, queue/job constants         |
| `packages/provider-adapter` | `ProviderAdapter` + InterServer/Contabo                                |
| `packages/domain`           | Nest feature modules used by api + worker                              |

## ProviderAdapter

```ts
interface ProviderAdapter {
  createInstance(spec): Promise<ProviderInstanceRef>
  deleteInstance(ref): Promise<void>
  startInstance / stopInstance / restartInstance / rebuildInstance
  getMetrics / getNodeCapacity / getConsole
}
```

`AgentBackedAdapter` implements instance ops via the Go agent. `InterServerAdapter` and `ContaboAdapter` only differ on host-level APIs (reboot the upstream VPS). Register `LibvirtAdapter` later without touching `ProvisioningService`.

## Scheduler

Best-fit among `status=ONLINE` nodes with `total - reserved - allocated >= ask`. Tie-break: most remaining RAM after placement. `NO_CAPACITY` is explicit — the instance is `WAITLISTED`, never queued forever.

Capacity reserve is an atomic Mongo `findOneAndUpdate` on `Node` (`reserved*` fields) backed by `SchedulerService.reserveCapacity`.

## Provisioning

Queue `provisioning`, 2 retries, exponential backoff.

1. Payment SUCCESS (or free plan)
2. `selectNode`
3. `reserveCapacity`
4. `adapter.createInstance`
5. `BOOTING` → `RUNNING`
6. On failure: release capacity, `ERROR`, notify

## Billing

**Money truth:** prepaid balances live in the app ledger (`Wallet` / `WalletTransaction`, whole NGN). Paystack is funding ingress and optional card checkout/renewal. Browser redirect is never success.

Paystack `transaction/initialize` stores `Payment PENDING` (instance checkout) or `WalletTransaction PENDING` (`wallet_fund_*`). Webhook is signature-verified (HMAC SHA512), fast-acked, processed on `billing.webhooks` with a Redis lock + unique `reference`. Branch: wallet ledger vs `Payment`. Only `charge.success` + `transaction/verify` with **amount/currency match** flips SUCCESS.

Wallet credits flip PENDING→SUCCESS before incrementing balance. Debits use a conditional Mongo transaction (`writeConcern` + `deductInTx` re-checking `balance >= amount`). Min fund ₦1,000. Channels: card, bank, USSD, bank_transfer. Pending funding older than 24h expires to FAILED.

Instance create: `payWith: 'wallet'` (default) transactional debit or `fund_required`; `payWith: 'checkout'` keeps unpaid CREATING + `instanceId` for `POST /v1/billing/checkout`.

Daily `subscription.cron`: optionally wallet-first renewals (`WALLET_FIRST_RENEWAL`) then saved-card charge → GRACE (+3d) → SUSPENDED (agent stop) → delete after 14d. See `docs/designs/wallet-ledger-paystack-funding.md`.

## Heartbeats

Agent POST `/internal/nodes/:id/heartbeat` every 10–30s. Watchdog every 30s: `>60s` DEGRADED, `>5min` OFFLINE. OFFLINE nodes are excluded from scheduling.

## Metrics

Agent pushes samples to `/internal/nodes/:id/metrics` → `UsageMetric`. Hourly rollup to `UsageRollup`. Prometheus is the graph source of truth long-term; MongoDB keeps billing-relevant rollups.

## AuthZ

`CombinedAuthGuard` (JWT cookie/bearer or `nc_live_` key) + `RolesGuard` + `CsrfGuard` (browser mutating requests) + `@nestjs/throttler`.

## Abuse control

- **Egress port 25:** the node agent applies `iptables FORWARD -p tcp --dport 25 -j DROP` per managed container at create/start (re-applied on agent restart, removed on delete).
- **Detection:** `abuse` queue, every 5 min. Aggregates `UsageMetric` (agent pushes docker-stats CPU per instance each heartbeat) over a 10-min window; ≥90% avg CPU with ≥3 samples creates an `OPEN` `AbuseCase` (`sustained_max_cpu`) + admin alert. No automated suspensions.
- **Resolution:** admin resolves → `none` | `suspendInstance` (agent stop + SUSPENDED) | `suspendAccount` | `terminateAccount` (USER TERMINATED, instances stopped). All actions send an AUP notice (email + in-app) so the customer can reply to appeal. A `termination-sweep` job (6h) permanently deletes instance data and marks the account DELETED after 14 days.
