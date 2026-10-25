# NairaCloud Backend

Control plane for NairaCloud Bootstrap Cloud.

| Process | Role |
|---|---|
| `apps/api` | NestJS HTTP API (`/v1`, `/internal`, `/docs`) |
| `apps/worker` | BullMQ processors (provisioning, billing, lifecycle, alerts) |
| `apps/ws-gateway` | Socket.IO `/ws` for instance status + console |
| `apps/node-agent` | Go agent on NODE-01 / NODE-02 (Docker runtime, HMAC or mTLS) |

Compute is behind `ProviderAdapter`. InterServer and Contabo adapters both call the Go agent for instance ops. A future KVM/libvirt adapter implements the same interface — the control plane does not change.

## Live (this VPS)

API is bound to `0.0.0.0:3000` (Compose) and published at `https://api.nairacloud.xyz`.

- Health: https://api.nairacloud.xyz/health
- Root: https://api.nairacloud.xyz/ (service info for uptime probes)
- OpenAPI UI: https://api.nairacloud.xyz/docs
- Spec: https://api.nairacloud.xyz/openapi.json
- Public stats: https://api.nairacloud.xyz/v1/public/stats
- WebSocket: `wss://api.nairacloud.xyz/socket.io/` (Socket.IO namespace `/ws`)

DNS: `api.nairacloud.xyz` A → `169.58.248.177`. Nginx vhost is in `deploy/nginx/api.nairacloud.xyz`. TLS: `certbot --nginx -d api.nairacloud.xyz`.

## Quick start

```bash
cp .env.example .env
# fill JWT_* and AGENT_HMAC_SECRET (openssl rand -base64 48)

# MongoDB = Atlas, Redis = Upstash (set DATABASE_URL / UPSTASH_* / REDIS_* in .env)
npm install
npx prisma generate --schema packages/prisma/schema.prisma
npx prisma db push --schema packages/prisma/schema.prisma
npm run prisma:seed

npm run start:api:dev       # http://localhost:3000
npm run start:worker:dev    # another terminal
npm run start:ws:dev        # another terminal, :3002
```

- OpenAPI UI: http://localhost:3000/docs
- OpenAPI JSON: http://localhost:3000/openapi.json
- Health: `GET /health`  Ready: `GET /ready`  Metrics: `GET /metrics`
- Root: `GET /` (service info, public)

Default seed admin: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`.

## Frontend contract

The API is cookie-session first so a Vite/Next SPA can call it with `credentials: 'include'`. See [docs/FRONTEND_INTEGRATION.md](docs/FRONTEND_INTEGRATION.md).

Never treat a Paystack redirect as payment success. Only the verified webhook flips `Payment.status`.

## Layout

```
apps/api  apps/worker  apps/ws-gateway  apps/node-agent
packages/prisma  packages/provider-adapter  packages/common  packages/domain
```

## Docs

| Doc | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Modules, queues, adapter boundary |
| [docs/FRONTEND_INTEGRATION.md](docs/FRONTEND_INTEGRATION.md) | Cookies, CSRF, errors, WS |
| [docs/SECURITY.md](docs/SECURITY.md) | Auth, Paystack, mTLS, backups |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Compose, env, migrations |
| [docs/AGENT.md](docs/AGENT.md) | Go agent protocol |
| [docs/LOGIN.md](docs/LOGIN.md) | How to log in (control plane, SSH, console) |
| [docs/USERS.md](docs/USERS.md) | User profile, password, notifications |
| [docs/LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md) | MVP gate |
| [docs/CS_AGENT.md](docs/CS_AGENT.md) | n8n Customer Service AI — reuse `/v1` + `nc_agent_` keys |
| [docs/METYS_SCOUTBEE.md](docs/METYS_SCOUTBEE.md) | ScoutBee + IPA on metys-ai (DNS, DNAT, compose) |
| [docs/NODE_ONBOARDING.md](docs/NODE_ONBOARDING.md) | Node onboarding — Falco/watchdog stack, bootstrap images, env flags, known issues |
| [docs/SECURE_HOST.md](docs/SECURE_HOST.md) | Incus secure controlled nodes — Ubuntu LTS, ZFS, UFW, Fail2Ban, unattended-upgrades |

## Out of scope (MVP)

KVM/libvirt, multi-region beyond InterServer+Contabo, Kubernetes, object storage product, managed DBs, GPU, 2FA (flag exists on `User`), automated instance backups.
