# NairaCloud

Naira-first cloud for developers in Nigeria. Customers buy **instances** (CPU, RAM, disk, network) priced in ₦ and paid with Paystack. Containers and host runtimes stay behind the control plane.

```text
Customer (web) ──► Control plane (API / worker / ws) ──► Node agent (Docker or Incus)
Admin (admin)  ──►                                              ▲
Waitlist       ──►                                              │
                                                         Compute hosts
```

## Monorepo layout

| Path | What it is |
| --- | --- |
| [`backend/`](./backend) | Control plane: NestJS API, BullMQ worker, Socket.IO gateway, Go node-agent |
| [`frontend/`](./frontend) | Next.js apps: customer `web` + operator `admin`, shared UI packages |
| [`waitlist/`](./waitlist) | Pre-launch waitlist site |
| [`scripts/`](./scripts) | Host helpers (Docker readiness, setup) |
| [`graphify-out/`](./graphify-out) | Codebase graph / studio export |
| [`tye.yaml`](./tye.yaml) | Local multi-service orchestration sketch |

## Products in this repo

- **Customer app** (`frontend/apps/web`) — marketing, auth, deploy wizard, instance dashboard, billing, docs
- **Admin app** (`frontend/apps/admin`) — nodes, instances, customers, plans, payments, quarantine, abuse
- **API** (`backend/apps/api`) — REST `/v1`, internal agent webhooks, OpenAPI
- **Worker** (`backend/apps/worker`) — provisioning, billing, lifecycle, alerts
- **WS gateway** (`backend/apps/ws-gateway`) — realtime instance status and console
- **Node agent** (`backend/apps/node-agent`) — Go process on each compute host

Instances are the billable object. The agent implements create/start/stop/rebuild/metrics behind `ProviderAdapter`. Hosts run either:

- **Docker** (default) — including DinD plans (`capSet: docker`)
- **Incus** (opt-in secure controlled) — Ubuntu 22.04/24.04 LTS hosts, ZFS/dir quotas, UFW + Fail2Ban, unattended-upgrades, shared Falco/watchdog stack — see [`backend/docs/SECURE_HOST.md`](./backend/docs/SECURE_HOST.md)

## Stack

| Layer | Choice |
| --- | --- |
| API / jobs | NestJS, BullMQ, MongoDB, Redis |
| Agent | Go, HMAC (+ optional mTLS) |
| Runtimes | Docker or Incus |
| Security | Falco + eBPF, systemd watchdog, AppArmor, egress iptables, UFW/Fail2Ban on Incus nodes |
| Frontend | Next.js 14 App Router, TypeScript, Tailwind, cookie sessions + CSRF |
| Payments | Paystack (₦) — webhook is source of truth, not the redirect |

## Quick start

### Backend

```bash
cd backend
cp .env.example .env   # JWT_*, AGENT_HMAC_SECRET, DATABASE_URL, Redis, Paystack, …
npm install
npm run start:api:dev      # :3000
npm run start:worker:dev
npm run start:ws:dev       # :3002
```

Health: `GET /health` · OpenAPI: `/docs` · Details: [`backend/README.md`](./backend/README.md)

### Frontend

```bash
cd frontend
npm install
# web  → apps/web
# admin → apps/admin
```

Follow [`frontend/SOURCE_OF_TRUTH.md`](./frontend/SOURCE_OF_TRUTH.md) and [`frontend/FRONTEND_PLAN.md`](./frontend/FRONTEND_PLAN.md).

### Waitlist (decommissioned)

The standalone waitlist site (`waitlist/`) is decommissioned. New customers sign up on the main site at `/signup` (or log in at `/login`). The `waitlist/` app now redirects to `https://www.nairacloud.xyz/signup`.

## Docs map

| Doc | Contents |
| --- | --- |
| [`backend/docs/ARCHITECTURE.md`](./backend/docs/ARCHITECTURE.md) | Control plane ↔ agent flow |
| [`backend/docs/SECURE_HOST.md`](./backend/docs/SECURE_HOST.md) | Incus secure controlled nodes |
| [`backend/docs/NODE_ONBOARDING.md`](./backend/docs/NODE_ONBOARDING.md) | Node onboard + Falco/watchdog |
| [`backend/docs/SECURITY.md`](./backend/docs/SECURITY.md) | Auth, Paystack, agent HMAC |
| [`backend/docs/PRICING.md`](./backend/docs/PRICING.md) | Pay-as-you-use: base plan + resource rank-up, traffic, MAU |
| [`backend/docs/SECURITY_MODEL.md`](./backend/docs/SECURITY_MODEL.md) | Instance capSets |
| [`backend/docs/AGENT.md`](./backend/docs/AGENT.md) | Agent RPC protocol |
| [`backend/docs/DEPLOYMENT.md`](./backend/docs/DEPLOYMENT.md) | Compose / env / deploy |
| [`frontend/SOURCE_OF_TRUTH.md`](./frontend/SOURCE_OF_TRUTH.md) | Frontend brand, UX, security rules |
| [`ENDPOINTS.md`](./ENDPOINTS.md) | Endpoint inventory |

## Security (short)

- Cookie sessions + CSRF for the SPA; never store JWTs in `localStorage`
- Agent traffic signed with HMAC (`X-Timestamp` / `X-Signature`); optional mTLS
- Per-instance egress deny (SMTP/25, cloud metadata, control plane) + breakout alerts
- CRITICAL Falco events → watchdog quarantine (stop instance, alert control plane)
- Incus nodes: Ubuntu LTS only, UFW (22/80/443 + agent port), Fail2Ban, unattended-upgrades

## Out of scope (MVP)

KVM/libvirt product UI, multi-region fabric, Kubernetes, object storage product, managed databases, GPU SKUs, customer 2FA (flag reserved), automated instance backups.

## License / ops

Private product repo. Production API notes and live URLs live in [`backend/README.md`](./backend/README.md).
