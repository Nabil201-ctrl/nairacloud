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
                              └── docker run/stop/rm
```

## Packages

| Package | Responsibility |
|---|---|
| `packages/prisma` | Schema, `PrismaService` |
| `packages/common` | DTOs, guards, env, crypto, error envelope |
| `packages/provider-adapter` | `ProviderAdapter` + InterServer/Contabo |
| `packages/domain` | Nest feature modules used by api + worker |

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

Capacity reserve is an optimistic SQL update on `Node`.

## Provisioning

Queue `provisioning`, 2 retries, exponential backoff.

1. Payment SUCCESS (or free plan)
2. `selectNode`
3. `reserveCapacity`
4. `adapter.createInstance`
5. `BOOTING` → `RUNNING`
6. On failure: release capacity, `ERROR`, notify

## Billing

Paystack `transaction/initialize` stores `Payment PENDING`. Webhook is signature-verified (HMAC SHA512), fast-acked, processed on `billing.webhooks` with a Redis lock + unique `reference`. Only `charge.success` + `transaction/verify` flips SUCCESS, creates `Subscription`, enqueues provisioning.

Daily `subscription.cron`: charge saved auth code → GRACE (+3d) → SUSPENDED (agent stop) → delete after 14d.

## Heartbeats

Agent POST `/internal/nodes/:id/heartbeat` every 10–30s. Watchdog every 30s: `>60s` DEGRADED, `>5min` OFFLINE. OFFLINE nodes are excluded from scheduling.

## Metrics

Agent pushes samples to `/internal/nodes/:id/metrics` → `UsageMetric`. Hourly rollup to `UsageRollup`. Prometheus is the graph source of truth long-term; Postgres keeps billing-relevant rollups.

## AuthZ

`CombinedAuthGuard` (JWT cookie/bearer or `nc_live_` key) + `RolesGuard` + `CsrfGuard` (browser mutating requests) + `@nestjs/throttler`.
