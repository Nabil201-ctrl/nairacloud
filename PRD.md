# NairaCloud PRD - v2.0: Open Source PaaS (Global, USD)

> **Deploy any open source app in 1 click. Pay in USD.**

---

## 1. Summary — What Changed

We are **NOT** selling raw VPS anymore. Raw VPS = abuse, crypto miners, low margin.

**New model:** Customer buys a **Cluster with Software Pre-Installed**.

- User picks app: Chatwoot, n8n, Supabase, WordPress, etc.
- User picks plan: Starter (1GB), Pro (2GB), Scale (4GB)
- We provision an **Incus cluster** with that app running + recommend if plan is enough
- Customer gets URL: `chatwoot-xxxx.nairacloud.app` + Stripe billing in USD

We are now **Coolify for the world** with USD pricing + Recommendation Engine.

---

## 2. New Features — Explain Like I'm 5

### Feature A: App Marketplace

Grid of open source apps. Like App Store. Each app has icon, description, RAM needed. Click **Deploy**.

### Feature B: Spec Recommendation Engine

Before provisioning, the system checks:

> "You selected Chatwoot but you picked 1GB plan. Chatwoot needs 2GB minimum. You will have bad experience."

Blocks or warns. This stops cluster overload.

### Feature C: Cluster with App — Not Empty VPS

**Before:** We gave empty Ubuntu. User had to install.

**Now:** We give `cluster-01` that already has **Chatwoot + Postgres + Redis + Caddy + SSL running**. User just logs in.

### Feature D: Expected Performance Card

For each plan + app, show what to expect:

> "2GB = 50 agents, 10k conversations/month, 300ms."

No surprise.

### Feature E: Developer Tools Tier

Separate category: Gitea, Jenkins, Supabase, Appwrite, Plane. These need different recommendations.

---

## 3. Technical PRD — For Programmers / Vibecoders

### 3.1 Architecture

```
Frontend (Next.js) -> NestJS API -> BullMQ Queue -> Go Node Agent -> Incus
                                       |-> Coolify API (optional, we wrap it)
                                       |-> Postgres (apps, clusters, users)
                                       |-> Redis (queue)
```

Go Agent lives on the main node. It has one job:

**Create Incus container from profile + inject docker-compose.yml for app**

### 3.2 Data Models — Add to Postgres

```prisma
model App {
  id              String   // "chatwoot"
  name            String   // "Chatwoot"
  category        String   // "support", "dev-tool", "ai", "website"
  icon            String   // url
  description     String
  dockerCompose   String   // raw compose file
  minRam          Int      // 1024 MB
  recommendedRam  Int      // 2048 MB
  minDisk         Int
  defaultPort     Int      // 3000
  envVars         Json     // [{key: "POSTGRES_PASSWORD", required: true}]
}

model Plan {
  id          String // "starter"
  name        String // "Starter"
  ram         Int    // 1024
  vcpu        Int    // 1
  disk        Int    // 20
  priceUsd    Int    // 5  (USD/month)
  stripePriceId String
}

model Cluster {
  id          String
  userId      String
  appId       String
  planId      String
  status      String // "provisioning", "running", "stopped", "failed"
  incusName   String // "cluster-customer1-chatwoot"
  domain      String // "chatwoot-xxxx.nairacloud.app"
  ipv4        String
  port        Int    // 2221
  createdAt   DateTime
}

model Recommendation {
  clusterId String
  ok        Boolean
  warning   String?
  expected  Json // {agents: 50, convos: 10000, latency: "300ms"}
}
```

### 3.3 API Endpoints — Update ENDPOINTS.md

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/apps` | GET | List all apps with min/recommended specs |
| `/api/v1/apps/:id` | GET | Get app details + performance expectations |
| `/api/v1/plans` | GET | List plans |
| `/api/v1/clusters` | POST | Body: `{appId, planId}` → 1. Call recommendation engine → 2. If not ok, return `400 {error: "Need 2GB minimum", recommendedPlan: "pro"}` → 3. If ok, push to BullMQ: `{type: "provision-cluster"}` |
| `/api/v1/clusters/:id` | GET | Status + logs (WS) |
| `/api/v1/clusters/:id` | DELETE | |
| `/api/v1/clusters/:id/start` | POST | |
| `/api/v1/clusters/:id/stop` | POST | |

### 3.4 Recommendation Engine — Core Logic

File: `backend/src/services/recommendation.service.ts`

```ts
function check(app: App, plan: Plan) {
  if (plan.ram < app.minRam) {
    return {
      ok: false,
      reason: MIN_RAM,
      recommended: findPlan(app.recommendedRam),
    };
  }
  if (plan.ram < app.recommendedRam) {
    return {
      ok: true,
      warning: SLOW,
      expected: getExpected(app, plan),
    };
  }
  return { ok: true, expected: getExpected(app, plan) };
}

function getExpected(app: App, plan: Plan) {
  // Lookup table — see table below
  // Return { agents, conversations, workflows, users, latency }
}
```

Must run **BEFORE** BullMQ job.

### 3.5 Go Node Agent — Update

**Current:** Agent creates Incus container.

**New:** Agent does:

```bash
incus launch ubuntu:22.04 <name> -p <plan>
incus config set <name> security.nesting true   # Because apps run Docker inside
# Inject docker-compose.yml for that App
incus exec <name> -- docker compose up -d
```

Report IP + status via WS to NestJS.

### 3.6 Frontend — New Pages

| Page | Description |
|------|-------------|
| `/clusters` | List of user's clusters |
<!-- | `/marketplace` | Grid of Apps, filter by category: All, Dev Tools, Support, AI, Website | -->
<!-- | `/marketplace/:appId` | App details, shows 3 plan cards with "Recommended" badge, shows Expected Performance card | -->
| `/clusters/:id` | Logs, domain, start/stop, upgrade plan button |

### 3.7 Non-Functional

**Security:** All clusters with `security.nesting=true` but `security.privileged=false`. Falco must monitor docker breakout.

**Billing:** Stripe subscription per cluster in USD. If payment fails, stop cluster after 3 days, delete after 7.

**Domains:** Wildcard `*.nairacloud.app` via Caddy. Auto SSL.

### 3.8 MVP Milestones — For Vibecoders — Build in 7 Days

| Day | Milestone |
|-----|-----------|
| Day 1-2 | Create `apps.json` with 10 apps + specs (use table below). Seed DB. |
| Day 3 | Build `recommendation.service.ts` + `GET /apps` + `GET /plans` |
| Day 4 | Update Go Agent to inject docker-compose.yml |
<!-- | Day 5 | Frontend marketplace grid + App detail page with recommendation warning | -->
| Day 6 | Provision flow end-to-end: Pick Chatwoot + Pro → See running cluster |
| Day 7 | Stripe integration + domain + Caddy |

**Ship Chatwoot + n8n + WordPress first.** That's your MVP.

---

## 4. Pricing — Naira Is the Anchor

The naira price is the one we choose. Every other currency is derived from it, in one
direction only.

| Plan | Naira / month | USD / month |
|------|---------------|-------------|
| Free | ₦0 | $0.00 |
| Starter | ₦3,500 | $2.63 |
| Basic | ₦7,000 | $5.26 |
| Standard | ₦14,000 | $10.51 |
| Pro | ₦28,000 | $21.02 |

USD is `naira / 1,332`, rounded to the cent. The rate was checked 2026-10-18 against two
independent sources (exchangerate-api 1332.35, fawazahmed0 1331.90). Do not set the two
currencies by hand: change the rate, or change the naira price, and let the other follow.

---

## 5. Tasks — Outstanding Work

_Reviewed 2026-10-18. Naira prices are published and the USD side is derived; the work below
is what is still open._

**Pricing & money**

- [ ] Naira is the anchor (₦3,500 / ₦7,000 / ₦14,000 / ₦28,000); USD is derived at a single
      documented rate (₦1,332 = $1). Today that rate lives only in this document — move it into
      one constant so nothing has to be recomputed by hand.
- [ ] `backend/scripts/seed-paas.ts` still hardcodes the old USD ladder ($5 / $10 / $20 / $40).
      Running it with `SEED_PLANS=1` would overwrite the live prices — make it derive from the
      naira ladder, or drop prices from it entirely.
- [ ] Dollar prices fall back to `priceNgn` when a region has no `regionPrices` entry, so any
      region other than `eu-central` renders a naira amount as dollars.
- [ ] Decide whether invoices need a VAT line (Nigeria VAT is 7.5%).

**Data hygiene**

- [ ] `Plan` documents carry a stray `currency: "USD"` field. It is not in the schema and no UI
      reads it — remove it, since it now contradicts `priceNgn` holding naira.
- [ ] Add a check that the published prices match `PLAN_NAIRA`
      (`frontend/apps/web/lib/plans.ts`) so the marketing mockups and the database cannot drift.

<!-- **Clusters & marketplace** -->

- [ ] `cluster.processor.ts` is still a stub: it never runs an app's `dockerCompose`, so nothing
      actually starts a cluster yet. This is the biggest gap.
- [ ] `App.envVars` is declared and prompted but unused — wire it up or delete it.
- [ ] `supabase`, `appwrite` and `plane` declare dependencies but ship no compose; the runner has
      to inject their env directly.
- [ ] Remove the credentials still baked into composes (Nextcloud
      `NEXTCLOUD_ADMIN_PASSWORD=changeme`, plus n8n, Jenkins and Gitea).
- [ ] Managed dependency pricing ($5/mo postgres/mysql/mariadb, $3/mo redis) is advertised in the
      deploy wizard but never charged.

**Node visibility & placement** (fixed 2026-10-18)

- [x] The scheduler dropped private nodes silently: a private node with an empty allowlist is
      unreachable by *every* caller, yet operators only ever saw a blanket `NO_CAPACITY`. It now
      logs the precise reason plus which nodes were skipped and why, and `selectNode` returns
      `NO_ONLINE_NODES` / `NOT_ALLOWLISTED` / `RUNTIME_INCOMPATIBLE` / `NO_ELIGIBLE_NODES` /
      `NO_CAPACITY` instead of one misleading code.
- [x] The admin node page derived its Public/Private badge from `purpose`, which can contradict
      `isPrivate` — the flag the scheduler actually uses. The badge now follows `isPrivate`,
      `purpose` is shown separately, and `nodes.service` exposes a derived `deadCapacity`
      (private + empty allowlist) that both admin pages warn about.
- [x] A policy gate is no longer reported to customers as "at capacity": the waitlist email and
      the deploy banner no longer claim capacity when capacity was not the cause. The real reason
      stays operator-side — allowlists and node state are infrastructure.
- [x] Instances no longer disclose node occupancy: the MOTD `Users on node:` line is gone and
      `nodeInstanceCount` was removed from the API → agent → instance-env path, so the number is
      never handed to the guest at all.
- [ ] Rollout for the MOTD change: rebuild the API from `main`, re-run onboarding ("Retry
      Onboard") per node so the `nairacloud/bootstrap:*` images are rebuilt with the new
      entrypoint, then recreate existing instances. The banner script is baked into those images,
      so restarting a guest alone does not remove the line.
- [ ] The node agent (Go) change (no longer passing `NAIRACLOUD_NODE_INSTANCES`) needs a release
      under Agent Releases to ship; until then the control plane simply stops sending the value.
- [ ] `mail/templates.ts` still carries the "noisy neighbour" email telling a customer they
      "share this instance with other workloads on the same node". Decide whether that stays.

**Dashboard**

- [ ] `/dashboard/clusters` prints the raw app id and no logo — `listClusters` returns the App
      `_id` with no name or slug, so the slug-keyed icon map never matches.

**Housekeeping**

- [ ] `apps/web` lint is broken: `.eslintrc.js` has an invalid top-level `ignores`, so
      `next lint` stops before checking anything.
- [x] Orphan `ghostnode` instance (`cmv8hbkgmh6zs1d27q8pbj`) purged 2026-10-18 — it was a
      soft-deleted record still holding host port 22000 on `contabo-eu-01`.

---

## Appendix: Recommended MVP Apps

| App | Category | minRam | recommendedRam | defaultPort |
|-----|----------|--------|----------------|-------------|
| Chatwoot | support | 1024 | 2048 | 3000 |
| n8n | dev-tool | 512 | 1024 | 5678 |
| WordPress | website | 512 | 1024 | 80 |
| Supabase | dev-tool | 4096 | 8192 | 80 |
| Gitea | dev-tool | 1024 | 2048 | 3000 |
| Jenkins | dev-tool | 2048 | 4096 | 8080 |
| Appwrite | dev-tool | 2048 | 4096 | 80 |
| Plane | dev-tool | 2048 | 4096 | 8080 |

---

## Appendix: MVP Pricing (USD / month)

| Plan | RAM | vCPU | Disk | Price |
|------|-----|------|------|-------|
| Starter | 1 GB | 1 | 20 GB | $5 |
| Pro | 2 GB | 2 | 40 GB | $10 |
| Scale | 4 GB | 4 | 80 GB | $20 |

---

*End of PRD v2.0*