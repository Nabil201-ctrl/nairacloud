# Instance Platform (Engine)

The canonical, living architecture for the NairaCloud instance platform lives in
the **`NabilaCloud-engine`** repository:

**Repo:** <https://github.com/NabilaCloud/nairacloud-engine>
**Core doc:** `docs/INSTANCE_PLATFORM.md`

This doc links the Backend control plane to that architecture. The platform is
built around the concept of an **Instance** — not a Docker container. A
customer buys an instance: a bounded amount of CPU, RAM, storage, networking,
and access. Everything underneath is an implementation detail.

## Core abstraction boundary

```
Instance → Resources → Runtime → Storage → Network → Deployment
```

- **Instance** — the customer's owned, billable, stateful object.
- **Resources** — CPU, RAM, storage, plan, capability profile, isolation level.
- **Runtime** — the execution environment (container or VM), behind an
  adapter. The control plane never imports a concrete runtime.
- **Storage** — durable data owned by the instance.
- **Network** — identity + shared node IPv4 + private IP + unique SSH/published ports + per-instance firewall + node-edge website host and domain bindings.
- **Deployment** — code delivery scoped to the instance.

## How it maps to this codebase

| Concept | Backend location |
| --- | --- |
| Control plane | `backend/apps/api` (NestJS), `backend/apps/worker` (BullMQ), `backend/apps/ws-gateway` |
| ProviderAdapter abstraction | `backend/packages/provider-adapter/src/adapter.interface.ts` |
| Scheduler | `backend/packages/domain/src/scheduler/scheduler.service.ts` |
| Provisioning | `backend/packages/domain/src/provisioning/provisioning.service.ts` |
| Instance state | `backend/packages/mongoose/src/schemas.ts` (`instanceSchema`, `InstanceStatus`) |
| Compute nodes | `backend/apps/node-agent` (Go) |

## How it maps to this codebase vs. the engine repo

The control plane implements the architecture; `nairacloud-engine` is the
canonical spec + runtime-agnostic reference implementation.

| Concept | Backend location | Engine repo |
| --- | --- | --- |
| Control plane | `backend/apps/api`, `backend/apps/worker`, `backend/apps/ws-gateway` | — |
| ProviderAdapter abstraction | `backend/packages/provider-adapter/src/adapter.interface.ts` | `src/adapter.ts` |
| Scheduler | `backend/packages/domain/src/scheduler/scheduler.service.ts` | `src/engine/scheduler.ts` |
| Provisioning | `backend/packages/domain/src/provisioning/provisioning.service.ts` | `src/engine/provisioning.ts` |
| Edge website routing | `backend/apps/node-agent/internal/edge/edge.go` | `docs/ARCHITECTURE.md` |
| Instance state | `backend/packages/mongoose/src/schemas.ts` (`instanceSchema`) | `src/instance.ts` |
| Compute nodes | `backend/apps/node-agent` (Go) | (runtime behind `ProviderAdapter`) |
| Identity / IDOR / audit / limits | `instances.service.ts` (ownership→404), `audit.interceptor.ts`, `@Audit` | `src/security.ts`; new `ResourceGovernorService` |

## Key rules to preserve the boundary

1. **Control plane never touches the runtime directly.** All compute operations
   go through `ProviderAdapter`.
2. **Placement is computed, not random.** The scheduler selects from live node
   capacity with a reserved headroom.
3. **Customers manage instances; they never see containers or host internals.**
4. **Customer identity is stable across rebuild/restart/migration.**

See `docs/ARCHITECTURE.md` for the current MVP control-plane flow, and the
`nairacloud-engine` repo for the full instance-platform design and contracts.
