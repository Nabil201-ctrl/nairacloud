# Frontend Development Guide

Developer-focused documentation for the NairaCloud frontend monorepo.

---

## 1. Project Structure

```
frontend/
├── FRONTEND_PLAN.md        # Product spec (WHAT to build)
├── SOURCE_OF_TRUTH.md      # Execution rules (HOW to build)
├── ENDPOINTS.md            # API contract reference
├── TESTING.md              # Playwright E2E testing guide
├── package.json            # Root workspace (npm workspaces)
├── apps/
│   ├── web/                # Customer app (marketing + auth + dashboard)
│   │   ├── app/            # Next.js 14 App Router pages
│   │   ├── components/     # App-specific components
│   │   ├── lib/            # API client instance, utilities
│   │   ├── middleware.ts   # Auth walls, role guards
│   │   ├── next.config.mjs # Rewrites, headers, CSP
│   │   └── Dockerfile
│   └── admin/              # Admin app (standalone, role-gated)
│       ├── app/            # Admin pages under /admin
│       ├── components/     # Admin-specific components
│       ├── lib/            # Admin API client
│       ├── middleware.ts   # Admin-only gate (role=ADMIN)
│       ├── next.config.mjs # Stricter CSP, no marketing trackers
│       └── Dockerfile
├── packages/
│   ├── ui/                 # Design system + custom components
│   │   ├── src/
│   │   │   ├── StatusDot.tsx
│   │   │   ├── ResourceGauge.tsx
│   │   │   ├── PlanCard.tsx
│   │   │   ├── CopyField.tsx
│   │   │   ├── TerminalPreview.tsx
│   │   │   ├── EmptyState.tsx
│   │   │   ├── CapacityBanner.tsx
│   │   │   ├── PriceTag.tsx
│   │   │   ├── Timeline.tsx
│   │   │   ├── skeleton.tsx
│   │   │   └── cn.ts
│   │   └── tailwind.config.ts
│   ├── api-client/         # Typed fetch wrapper (CSRF, refresh, errors)
│   │   └── src/
│   │       ├── client.ts   # createClient(), ApiError, envelope types
│   │       └── index.ts    # Exports
│   └── config/             # Shared tooling config
│       ├── tsconfig.base.json
│       ├── tailwind.preset.cjs
│       └── tokens.css
```

**Key principle:** `apps/web` and `apps/admin` are **separate deployments** with separate bundles, CSP, CORS origins. Never import admin code into web.

---

## 2. Development Setup

### Prerequisites

- Node.js 20+
- pnpm (or npm/yarn)
- Backend API running locally or remote

### Install & Run

```bash
cd frontend
npm install

# Start both apps in dev (web: 3001, admin: 3003)
npm run dev          # From root (if configured) or:
cd apps/web && npm run dev
cd apps/admin && npm run dev
```

### Environment Variables

**apps/web/.env.local**

```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=http://localhost:3002
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_test_xxx
```

**apps/admin/.env.local**

```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_WS_URL=http://localhost:3002
```

### Typecheck & Lint

```bash
# Per app
cd apps/web && npm run typecheck && npm run lint
cd apps/admin && npm run typecheck && npm run lint

# Packages
cd packages/ui && npm run typecheck
cd packages/api-client && npm run typecheck
```

---

## 3. Architecture Overview

### Two Apps, Separate Deployments

| Aspect           | `apps/web` (Customer)                           | `apps/admin` (Admin)                    |
| ---------------- | ----------------------------------------------- | --------------------------------------- |
| **Route prefix** | `/` (marketing), `/dashboard/*`, `/login`, etc. | `/admin/*`                              |
| **Port (dev)**   | 3001                                            | 3003                                    |
| **Auth**         | Customer + middleware walls                     | `role=ADMIN` only (fail-closed)         |
| **CSP**          | Standard                                        | Stricter (no analytics, no unsafe-eval) |
| **CORS origin**  | `https://app.nairacloud.xyz`                    | `https://admin.nairacloud.xyz`          |
| **Bundle**       | Marketing + dashboard                           | Admin panel only                        |

### Package Dependency Graph

```
apps/web  ──► @nairacloud/ui, @nairacloud/api-client
apps/admin──► @nairacloud/ui, @nairacloud/api-client
```

---

## 4. API Client (`@nairacloud/api-client`)

### Core Pattern

```typescript
// apps/web/lib/api.ts
import { createClient } from '@nairacloud/api-client';

const api = createClient(process.env.NEXT_PUBLIC_API_URL!);

export async function getInstances() {
  return api.get<Instance[]>('/v1/instances');
}

export async function createInstance(data: CreateInstanceDto) {
  return api.post<Instance>('/v1/instances', data);
}
```

### Features Built In

| Feature              | Implementation                                                        |
| -------------------- | --------------------------------------------------------------------- |
| **Cookie auth**      | `credentials: 'include'` on every request                             |
| **CSRF protection**  | Reads `nc_csrf` cookie → sends `X-CSRF-Token` header on mutations     |
| **Auto-refresh**     | On `401 UNAUTHORIZED` → calls `POST /v1/auth/refresh` → retries once  |
| **CSRF recovery**    | On `403 CSRF_REJECTED` → refresh → retry                              |
| **Typed errors**     | `ApiError` with `code`, `message`, `requestId`                        |
| **Envelope parsing** | Strips `{ success, data, meta, requestId }` → returns `data` directly |

### Error Handling

```typescript
import { ApiError, ApiErrorCode } from '@nairacloud/api-client';

try {
  await api.post('/v1/instances', payload);
} catch (e) {
  if (e instanceof ApiError) {
    switch (e.code) {
      case 'NO_CAPACITY':
        // Show waitlist banner
        break;
      case 'HOSTNAME_TAKEN':
        // Inline form error
        break;
      case 'PAYMENT_REQUIRED':
        // Redirect to checkout
        break;
    }
  }
}
```

### Stable Error Codes (UI switches on these)

```
UNAUTHORIZED | FORBIDDEN | CSRF_REJECTED | EMAIL_UNVERIFIED
INVALID_CREDENTIALS | OTP_INVALID | OTP_EXPIRED
NO_CAPACITY | PAYMENT_REQUIRED | HOSTNAME_TAKEN
SUSPENDED | NOT_RUNNING | RATE_LIMITED
```

---

## 5. UI Components (`@nairacloud/ui`)

### Design Tokens (Single Source)

Defined in `packages/config/tokens.css` as CSS variables. **Never use raw hex in components.**

```css
/* Key tokens */
--bg: #000000;
--main: #1a1a1a;
--card: #0d0d0d;
--surface: #101010;
--surface-hover: #161616;
--border: rgba(255, 255, 255, 0.08);
--border-subtle: rgba(255, 255, 255, 0.05);
--text: #ffffff;
--text-secondary: #a1a1a1;
--text-muted: #666666;
--accent: #4ec9b0; /* Only accent color - use sparingly */
--accent-hover: #6dd3c0;
--accent-fg: #000000;
--danger: #f48771;
--warning: #cca700;
--info: #3794ff;
```

### Available Components

| Component         | Purpose                                                | Key Props                                          |
| ----------------- | ------------------------------------------------------ | -------------------------------------------------- |
| `StatusDot`       | Instance/node status (Running/Stopped/Error/Suspended) | `status: InstanceStatus`                           |
| `ResourceGauge`   | CPU/RAM/Disk radial or bar gauge                       | `value: number, max?: number, label?: string`      |
| `PlanCard`        | Plan selection in deploy wizard                        | `plan: Plan, onSelect, disabled?, capacityBanner?` |
| `CopyField`       | Click-to-copy (IP, SSH cmd, API key)                   | `value: string, label?: string`                    |
| `TerminalPreview` | Styled mono block (read-only)                          | `lines: string[]`                                  |
| `EmptyState`      | Illustration + CTA for empty lists                     | `icon, title, description, action`                 |
| `CapacityBanner`  | "Plan unavailable — join waitlist"                     | `planName: string`                                 |
| `PriceTag`        | ₦ mono formatted currency                              | `amount: number` (kobo), `formatNaira()` util      |
| `Timeline`        | Audit log / incident feed                              | `items: TimelineItem[]`                            |
| `Skeleton` family | Loading placeholders                                   | `CardSkeleton`, `TableSkeleton`, etc.              |

### shadcn/ui Primitives (Installed in `@nairacloud/ui`)

`button`, `input`, `select`, `dropdown-menu`, `dialog`, `sheet`, `tabs`, `table`, `badge`, `card`, `toast` (sonner), `tooltip`, `progress`, `skeleton`, `command`, `avatar`, `separator`, `switch`, `checkbox`, `radio-group`, `alert`, `popover`, `accordion`, `pagination`

### Usage

```tsx
import { StatusDot, PriceTag, CardSkeleton } from "@nairacloud/ui";

<StatusDot status="RUNNING" />
<PriceTag amount={500000} />  {/* ₦5,000.00 */}
<CardSkeleton />
```

---

## 6. Authentication Flow

### Middleware Walls (`apps/web/middleware.ts`)

```typescript
// Unverified → /verify-email
// Authed on /login|/signup → /dashboard
// First verified login → /onboarding (once)
```

### Auth Pages (Route Inventory)

```
/signup → /verify-email → /login → /forgot-password → /reset-password → /onboarding
```

### Cookie Session (No localStorage JWTs)

| Cookie       | httpOnly | Max-Age | Purpose                  |
| ------------ | -------- | ------- | ------------------------ |
| `nc_access`  | ✅       | 15 min  | JWT access token         |
| `nc_refresh` | ✅       | 7 days  | JWT refresh token        |
| `nc_csrf`    | ❌       | Session | Double-submit CSRF token |

### Programmatic Auth (API Keys)

```typescript
// Header for API key auth (bypasses CSRF)
Authorization: Bearer nc_live_<secret>
```

---

## 7. Realtime (WebSocket)

### Connection

```typescript
import { io } from 'socket.io-client';

const socket = io(NEXT_PUBLIC_WS_URL, {
  path: '/ws',
  auth: { token: accessToken }, // or rely on cookies
  transports: ['websocket', 'polling'],
});
```

### Events

| Event                            | Direction               | Payload                  |
| -------------------------------- | ----------------------- | ------------------------ |
| `instance.status.changed`        | Server → Client         | `{ instanceId, status }` |
| `instance.provisioning.progress` | Server → Client         | `{ instanceId, step }`   |
| `alert.new`                      | Server → Client         | `{ alert }`              |
| `node.status.changed`            | Server → Client (admin) | `{ nodeId, status }`     |
| `console.data`                   | Server → Client         | `{ data }`               |
| `console.subscribe`              | Client → Server         | `{ instanceId, token }`  |
| `console.input`                  | Client → Server         | `{ data }`               |

### Console (xterm.js)

```typescript
// 1. Get short-lived token (60s TTL)
const { token } = await api.get<{ token: string }>(`/v1/instances/${id}/console-token`);

// 2. Subscribe
socket.emit('console.subscribe', { instanceId: id, token });

// 3. Listen for output
socket.on('console.data', ({ data }) => term.write(data));

// 4. Send input
term.onData((data) => socket.emit('console.input', { data }));
```

### Fallback

If socket drops → 5s polling fallback for instance status.

---

## 8. Key UX Patterns (Enforced)

| Pattern                 | Rule                                                                |
| ----------------------- | ------------------------------------------------------------------- |
| **Destructive actions** | Always `<Dialog>` confirm; Delete Instance = type hostname          |
| **Loading**             | `<Skeleton>` for tables/cards — never blank white flash             |
| **Empty states**        | Always illustration + one clear CTA — never "No data"               |
| **Errors**              | Toast (transient) / inline `<Alert>` (form) / full page (404/500)   |
| **Realtime**            | WebSocket first, 5s polling fallback                                |
| **Currency**            | Always `₦` + mono font (`PriceTag` / `formatNaira()`)               |
| **Capacity**            | Never silently fail — disabled card + `<CapacityBanner>` + waitlist |
| **Mobile**              | Sidebar → hamburger/bottom sheet; tables → stacked cards <768px     |

---

## 9. Route Inventory (from `FRONTEND_PLAN.md` §7)

### Public

`/` `/pricing` `/status` `/docs/*` `/terms` `/privacy` `/aup`

### Auth

`/signup` `/login` `/verify-email` `/forgot-password` `/reset-password` `/onboarding`

### Dashboard (Customer)

```
/dashboard
/dashboard/instances
/dashboard/instances/new        # Deploy wizard (5 steps)
/dashboard/instances/[id]       # Tabs: overview/console/metrics/networking/backups/settings
/dashboard/ssh-keys
/dashboard/billing/subscriptions
/dashboard/billing/invoices
/dashboard/billing/payment-methods
/dashboard/usage
/dashboard/api-keys
/dashboard/support
/dashboard/support/[id]
/dashboard/settings
```

### Admin (role=ADMIN)

```
/admin
/admin/nodes
/admin/nodes/[id]
/admin/instances
/admin/instances/[id]
/admin/customers
/admin/customers/[id]
/admin/plans
/admin/payments
/admin/subscriptions
/admin/usage
/admin/incidents
/admin/abuse
/admin/audit-logs
/admin/settings
```

---

## 10. Build & Deploy

### Build Commands

```bash
# Customer app
cd apps/web && npm run build    # Output: .next/standalone

# Admin app
cd apps/admin && npm run build  # Output: .next/standalone
```

### Docker (Production)

```dockerfile
# apps/web/Dockerfile / apps/admin/Dockerfile
FROM node:20-alpine AS base
# ... install deps, build, copy standalone output
CMD ["node", "server.js"]
```

### Deploy Targets

| App   | Domain                 | Port |
| ----- | ---------------------- | ---- |
| web   | `app.nairacloud.xyz`   | 3001 |
| admin | `admin.nairacloud.xyz` | 3003 |

### Environment (Production)

```env
# Both apps
NEXT_PUBLIC_API_URL=https://api.nairacloud.xyz
NEXT_PUBLIC_WS_URL=wss://api.nairacloud.xyz
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_live_xxx
```

---

## 11. Testing

### E2E (Playwright)

```bash
# Install browsers
npm run test:e2e:install

# Run all
npm run test:e2e

# Specific suite
npm run test:e2e:web      # Customer portal
npm run test:e2e:admin    # Admin portal

# Debug
npm run test:e2e:ui
npx playwright test --headed
```

### Test Structure

```
apps/web/tests/
  ├── fixtures.ts         # Auth fixtures, test users
  ├── utils.ts            # Helpers
  ├── vps-provisioning.spec.ts
  └── api-integration.spec.ts

apps/admin/tests/
  ├── fixtures.ts
  ├── utils.ts
  └── admin-provisioning.spec.ts
```

### Selectors

Use `data-testid` attributes:

```tsx
<button data-testid="create-instance">Create</button>
```

```typescript
await page.click('[data-testid="create-instance"]');
```

### CI

Runs on PRs via GitHub Actions (see `.github/workflows/ci.yml`).

---

## 12. Adding a New Page (Checklist)

1. **Route** — Add to `FRONTEND_PLAN.md` §7 inventory
2. **Layout** — Choose: `MarketingLayout` / `AuthLayout` / `DashboardLayout` / `AdminLayout`
3. **Sidebar** — Add to nav if needed (verbatim from §1.3/§1.4)
4. **Skeleton** — Create loading state with `@nairacloud/ui` skeletons
5. **Empty state** — Illustration + CTA using `EmptyState`
6. **Error state** — Toast / inline Alert / full page
7. **API** — Use `@nairacloud/api-client` typed methods
8. **Realtime** — Subscribe to WS events if live data needed
9. **Types** — Define Zod schemas for forms, infer TS types
10. **Test** — Add Playwright test for happy path
11. **Verify** — `npm run typecheck && npm run lint && npm run test:e2e`

---

## 13. Common Tasks

### Add a New API Endpoint to Client

```typescript
// 1. Backend: Add endpoint, regenerate openapi.json
// 2. Frontend: Use api.post/get/patch/del directly (no codegen needed)
// 3. Or: Run codegen (orval/hey-api) against openapi.json for full types
```

### Add a New UI Component

```bash
# 1. Create in packages/ui/src/NewComponent.tsx
# 2. Export from packages/ui/src/index.ts
# 3. Add to SOURCE_OF_TRUTH.md §4 custom components table
# 4. Use in apps/web or apps/admin
```

### Update Design Tokens

```bash
# 1. Edit packages/config/tokens.css
# 2. Rebuild apps (tokens are CSS vars, no rebuild strictly needed)
# 3. Verify both apps render correctly
```

### Debug CSRF Issues

```bash
# Check cookies in browser DevTools:
# nc_access (HttpOnly), nc_refresh (HttpOnly), nc_csrf (readable)

# Common causes:
# - Cookie domain mismatch (COOKIE_DOMAIN=.nairacloud.xyz)
# - CORS origin not in CORS_ORIGINS
# - credentials: 'include' missing on fetch
# - Mutating request without X-CSRF-Token header
```

---

## 14. Security Rules (Frontend Scope)

1. **Never store JWT in localStorage/sessionStorage** — cookies only
2. **`NEXT_PUBLIC_*` allowlist only:** API URL, WS URL, Paystack public key, app URLs
3. **No `dangerouslySetInnerHTML` for user content** — render as text
4. **Admin middleware:** Checks `role===ADMIN` + server `GET /v1/auth/me` gate, fail-closed to `/login`
5. **API keys:** Show raw secret ONCE with copy + warning
6. **Headers via `next.config`:** CSP, `frame-ancestors 'self'`, `referrer-policy`, `X-Content-Type-Options`, HSTS

---

## 15. Quick Reference

```bash
# Dev servers
cd apps/web && npm run dev      # http://localhost:3001
cd apps/admin && npm run dev    # http://localhost:3003

# Typecheck all
cd apps/web && npm run typecheck
cd apps/admin && npm run typecheck
cd packages/ui && npm run typecheck
cd packages/api-client && npm run typecheck

# Lint all
cd apps/web && npm run lint
cd apps/admin && npm run lint

# Build for production
cd apps/web && npm run build
cd apps/admin && npm run build

# E2E tests
cd frontend && npm run test:e2e
npm run test:e2e:web
npm run test:e2e:admin

# OpenAPI reference
# Backend: GET /openapi.json
# Frontend: Use @nairacloud/api-client or generate types
```

---

## 16. Related Documentation

| File                                   | Purpose                                        |
| -------------------------------------- | ---------------------------------------------- |
| `FRONTEND_PLAN.md`                     | Product spec (routes, features, UX)            |
| `SOURCE_OF_TRUTH.md`                   | Execution rules (brand, security, quality)     |
| `ENDPOINTS.md`                         | Complete API endpoint reference                |
| `TESTING.md`                           | Playwright testing guide                       |
| `backend/docs/FRONTEND_INTEGRATION.md` | API integration details (CORS, auth, realtime) |
| `backend/docs/ARCHITECTURE.md`         | System architecture (backend perspective)      |

---

_Last updated: 2026-09-28_
_Source of truth: `frontend/SOURCE_OF_TRUTH.md` and `frontend/FRONTEND_PLAN.md`_
