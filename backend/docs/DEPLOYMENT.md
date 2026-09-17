# Deployment

## Local

```bash
cp .env.example .env
# set DATABASE_URL (MongoDB Atlas), UPSTASH_REDIS_* / REDIS_* (TLS) — no local Mongo/Redis containers
npm install
npx prisma db push --schema packages/prisma/schema.prisma
npm run prisma:seed
npm run start:api:dev
npm run start:worker:dev
npm run start:ws:dev
```

Observability stack:

```bash
docker compose --profile obs up -d
```

Grafana: http://localhost:3101 (admin/admin). Prometheus: :9090. Loki: :3100.

## Apps on the same compose network

```bash
docker compose --profile app up -d --build
```

Push schema as a one-shot:

```bash
docker compose --profile app run --rm api npx prisma db push --schema packages/prisma/schema.prisma
```

## Node agents

Build on each host:

```bash
cd apps/node-agent
go build -o /usr/local/bin/nairacloud-agent .
```

systemd (sketch): `CONTROL_PLANE_URL`, `AGENT_HMAC_SECRET` (same as API), `NODE_NAME=NODE-01`, `NODE_PROVIDER=interserver`. Prefer mTLS in production (`AGENT_TLS_CERT`, `AGENT_TLS_KEY`).

## Nightly MongoDB backup

```bash
mongodump --uri="$DATABASE_URL" --archive | aws s3 cp - s3://nairacloud-backups/mongo/$(date -u +%F).archive
```

Prefer Atlas automated backups in production. Keep copies off both NODE-01 and NODE-02.

## Env

See `.env.example`. Production must set `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` or `lax` depending on apex/www split, `COOKIE_DOMAIN`, `CORS_ORIGINS`, Paystack **live** keys, `EMAIL_PROVIDER=resend`, `SENTRY_DSN`.
