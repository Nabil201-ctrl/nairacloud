# Deployment

## Local

```bash
cp .env.example .env
# set DATABASE_URL (MongoDB Atlas), UPSTASH_REDIS_* / REDIS_* (TLS) — no local Mongo/Redis containers
npm install
npm run start:api:dev
npm run start:worker:dev
npm run start:ws:dev
```

Mongo schema is managed with Mongoose (`packages/mongoose`); there is no migration step or seed CLI — collection/plan seeding is done in-app (see `PlanSeeder`) or via the admin plans API. To run containers locally: `docker compose up -d redis` (a local Redis for BullMQ).

Observability stack:

```bash
docker compose --profile obs up -d
```

Grafana: http://localhost:3101 (admin/admin). Prometheus: :9090. Loki: :3100.

## Apps on the same compose network

```bash
docker compose --profile app up -d --build
```

## Node agents

Build on each host:

```bash
cd apps/node-agent
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o /usr/local/bin/nairacloud-agent .
```

systemd (sketch): `CONTROL_PLANE_URL`, `AGENT_HMAC_SECRET` (same as API), `NODE_NAME=NODE-01`, `NODE_PROVIDER=interserver`. Prefer mTLS in production (`AGENT_TLS_CERT`, `AGENT_TLS_KEY`).

The agent enforces the **SMTP port-25 egress block** at container create/start (`iptables FORWARD --dport 25 -j DROP`, idempotent, re-applied on restart) and pushes **per-instance usage** (docker-stats CPU/mem/network) on the heartbeat loop to `/internal/nodes/:id/metrics` — the abuse scan consumes those samples. Deploying the rebuilt binary is a manual step per node (no SSH automation in this repo).

The agent is a Go binary; there is no build step for it in docker compose. Typical replace procedure on a node: copy the new binary to `/usr/local/bin/nairacloud-agent`, stop the old agent (kill its PID, often stashed in `/opt/nairacloud/agent.pid`), then start it again (`/opt/nairacloud/start-agent.sh`). Verify with `iptables -L FORWARD -n | grep 25` and a dashboard instance appearing as RUNNING with consumption in the usage graphs.

## Nightly MongoDB backup

```bash
mongodump --uri="$DATABASE_URL" --archive | aws s3 cp - s3://nairacloud-backups/mongo/$(date -u +%F).archive
```

Prefer Atlas automated backups in production. Keep copies off both NODE-01 and NODE-02.

## Env

See `.env.example`. Production must set `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` or `lax` depending on apex/www split, `COOKIE_DOMAIN`, `CORS_ORIGINS`, Paystack **live** keys, `EMAIL_PROVIDER=resend`, `SENTRY_DSN`.
