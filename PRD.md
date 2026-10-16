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
| `/marketplace` | Grid of Apps, filter by category: All, Dev Tools, Support, AI, Website |
| `/marketplace/:appId` | App details, shows 3 plan cards with "Recommended" badge, shows Expected Performance card |
| `/clusters` | List of user's clusters |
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
| Day 5 | Frontend marketplace grid + App detail page with recommendation warning |
| Day 6 | Provision flow end-to-end: Pick Chatwoot + Pro → See running cluster |
| Day 7 | Stripe integration + domain + Caddy |

**Ship Chatwoot + n8n + WordPress first.** That's your MVP.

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