# NairaCloud — Pre-Launch Checklist

Status: **late beta — not launch-ready**. This is the working checklist to get
from "works on the main node" to "safe to open to paying customers".

Legend: `[ ]` todo · `[~]` in progress · `[x]` done

---

## P0 — Blockers (do not launch without these)

- [x] **Clean-build + boot gate in CI.** `backend-build-smoke` compiles the
      control plane from scratch and boots `api`, `worker` and `ws-gateway`
      against throwaway Mongo/Redis, with `npm run typecheck`. Catches the
      Nest DI / logger-recursion class of failure that reached production.
      (`backend/scripts/smoke-boot.mjs`, `.github/workflows/ci.yml`)
- [x] **Quarantine dry-run / alert-only mode.** Falco events still record and
      alert, but no longer suspend instances or notify owners unless
      `SECURITY_QUARANTINE_MODE=enforce`. Default is `dry-run`.
      (`nodes.service.ts`, `env.ts`, admin quarantine page).
- [ ] **Load / chaos pass.** Concurrent provisions, Paystack webhook replay,
      node restart mid-provision, worker restart under load. Record pass/fail
      and the breaking point.
- [ ] **HA / second node.** Control plane + main node are single points of
      failure. Add at least one more compute node and a health-based evacuation
      path; document control-plane recovery.
- [ ] **Monitoring + alerting + rollback.** Uptime checks on api/worker/ws,
      queue-depth alarms, error-rate alarms, and a one-command rollback to the
      previous known-good deploy.
- [x] **Payment reliability.** Measure the stuck-instance rate that forced the
      manual retry + polling escape hatch (`afe2961`); drive it to ~0 with
      idempotent webhook handling and reconciliation. *Added payment
      reconcile repeatable job (every 5 min) that re-verifies payments stuck
      in CREATING state with Paystack; CI grep for placeholder secrets.*
- [ ] **Abuse / support runbook.** What to do on a real breakout, a false
      positive, a payment dispute, and a compromised instance.

## P1 — Should have

- [ ] **Instance lifecycle/rolling updates.** Existing instances don't pick up
      entrypoint/agent changes without a rebuild (banners were patched by hand).
      Add a managed migration/rebuild path.
- [x] **First-class website routing.** One node-managed Caddy edge owns 80/443,
      routes by Host header to each instance origin, returns 404 for the bare
      node IP in multi-tenant mode, and de-duplicates Host claims. Customer
      ports remain separate DNAT allocations starting at 23000.
- [ ] **Cluster ingress / failover.** A site is still pinned to one node; its
      sslip.io URL changes if the instance moves. Add health-based evacuation
      or a stable ingress tier before claiming HA.
- [ ] **Quarantine false-positive telemetry.** Run dry-run for a measured
      period, tag false positives, then promote individual rules to enforce.
- [ ] **Load/fault tests in CI or a staging env** for the provisioning engine
      (loopback ext4 image + DinD capability profiles).
- [x] **Frontend build gates in CI for both apps** (typecheck + build), so web
      and admin can't ship broken via Vercel auto-deploy. Fixed the nested
      workspace install (`npm --prefix frontend`) and dropped the broken
      `next lint` / Playwright steps.
- [ ] **Frontend ESLint + e2e in CI.** Work in progress: ESLint configs
      (`eslint`, `eslint-config-next`) have been installed and minimal configs
      added to `frontend/.eslintrc.js`, but `next lint` compatibility with the
      installed ESLint version requires further tuning. A real e2e job requires
      Playwright browsers + a running server; this is a P2 follow-up.
- [ ] **Secrets rotation** for node agent HMAC, JWT, Paystack, and onboard key;
      confirm no secrets in git history. *Added runtime validation in
      `env.ts` + CI grep step that warns on placeholder values.*

## P2 — Nice to have

- [ ] Staging environment that mirrors prod topology.
- [ ] Cost/usage reconciliation against the node agent's observed usage (renewals use `max(plan, peak, allocated*)` + traffic; see `docs/PRICING.md`).
- [ ] Customer-facing status page wired to real health checks.
- [ ] Automated dependency/security scanning review (supply-chain workflow).

---

## Operational readiness (config / infra / finance)

- [ ] JWT secrets and `AGENT_HMAC_SECRET` rotated off `.env.example` values
- [ ] `COOKIE_SECURE=true` behind HTTPS
- [ ] `CORS_ORIGINS` locked to production SPA origins
- [ ] Paystack live keys + webhook URL `https://api.nairacloud.xyz/v1/billing/webhooks/paystack` verified
- [ ] Seed admin password changed
- [ ] NODE-01 and NODE-02 agents registered, heartbeats green
- [ ] Caddy edge active on every compute node (`systemctl is-active caddy`)
- [ ] Two sites on one node reachable over distinct HTTPS Hosts; bare node IP returns 404
- [ ] Scheduler `NO_CAPACITY` path tested (waitlist, not silent queue)
- [ ] Free plan and paid checkout both provision
- [ ] Failed renewal enters GRACE then SUSPENDED (instance stopped)
- [ ] `/docs` disabled or basic-auth’d in production if you do not want it public
- [ ] Nightly `mongodump` / Atlas backups to off-node object storage
- [ ] Sentry DSN + Prometheus scrape of `/metrics`
- [ ] SMTP 25 blocked on customer containers (agent iptables rule active on NODE-01/NODE-02)
- [ ] Abuse scan producing cases and admin resolve actions verified end to end
- [ ] Rate limits observed on `/v1/auth/*` and `POST /v1/instances`
- [ ] OpenAPI consumed by the frontend client generator

---

## How to run the new gate locally

```bash
# throwaway backing services
docker run -d --rm --name nc-smoke-mongo -p 27018:27017 mongo:7
docker run -d --rm --name nc-smoke-redis -p 6380:6379 redis:7-alpine

cd backend
export DATABASE_URL="mongodb://127.0.0.1:27018/nairacloud_smoke" \
       REDIS_URL="redis://127.0.0.1:6380" REDIS_HOST=127.0.0.1 REDIS_PORT=6380 \
       JWT_ACCESS_SECRET="smoke_access_secret_0123456789_0123456789" \
       JWT_REFRESH_SECRET="smoke_refresh_secret_0123456789_0123456789" \
       AGENT_HMAC_SECRET="smoke_agent_hmac_secret_0123456789" \
       NODE_ENV=test API_PORT=3010 WS_PORT=3012

npm run typecheck
npm run build
npm run smoke   # boots api, worker, ws-gateway; fails on any startup crash
```

## Quarantine mode

| Value               | Behaviour                                                        |
| ------------------- | ---------------------------------------------------------------- |
| `dry-run` (default) | Record event + alert admins. **No** suspend, **no** owner notify. |
| `enforce`           | Suspend instance, notify owner with the 2-day appeal window.     |

Set `SECURITY_QUARANTINE_MODE=enforce` only after the falco ruleset has survived
a dry-run period with an acceptable false-positive rate.
