# NairaCloud Admin Platform - API Endpoints

**Base URL:** `https://api.nairacloud.xyz/v1`  
**WebSocket:** `wss://api.nairacloud.xyz/ws`  
**Admin Frontend:** `https://admin.nairacloud.xyz`

---

## Authentication (`/v1/auth`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/auth/signup` | Register new user |
| `POST` | `/v1/auth/verify-email` | Verify email with token |
| `POST` | `/v1/auth/resend-verification` | Resend verification email |
| `POST` | `/v1/auth/login` | Login (returns JWT + refresh cookies) |
| `POST` | `/v1/auth/logout` | Logout (clears cookies) |
| `POST` | `/v1/auth/refresh` | Refresh access token |
| `POST` | `/v1/auth/forgot-password` | Request password reset |
| `POST` | `/v1/auth/reset-password` | Reset password with token |
| `GET` | `/v1/auth/me` | Get current user profile |

---

## User Management (`/v1/users`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/users/me` | Get current user profile |
| `PATCH` | `/v1/users/me` | Update profile |
| `PATCH` | `/v1/users/me/password` | Change password |
| `DELETE` | `/v1/users/me` | Delete account |
| `GET` | `/v1/users/me/notifications-settings` | Get notification settings |
| `PATCH` | `/v1/users/me/notifications-settings` | Update notification settings |

---

## Admin API (`/v1/admin`) — *Admin only*

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/admin/overview` | Dashboard overview stats |
| `GET` | `/v1/admin/nodes` | List all nodes |
| `POST` | `/v1/admin/nodes/onboard` | Onboard new node |
| `POST` | `/v1/admin/nodes/probe` | Probe node via SSH |
| `GET` | `/v1/admin/nodes/:id` | Get node details |

---

## Nodes (Customer) (`/v1/nodes`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/nodes` | List user's nodes |
| `GET` | `/v1/nodes/:id` | Get node details |

---

## Instances (`/v1/instances`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/instances` | Create instance |
| `GET` | `/v1/instances` | List instances |
| `GET` | `/v1/instances/health` | Fleet health: instance + nested service status |
| `GET` | `/v1/instances/:id` | Get instance details |
| `GET` | `/v1/instances/:id/health` | Live health of one instance and its nested services |
| `POST` | `/v1/instances/:id/action` | Perform power action: START, STOP, REBOOT, REBUILD |
| `PATCH` | `/v1/instances/:id` | Update instance metadata (hostname, autoRenew) |
| `POST` | `/v1/instances/:id/start` | Start instance |
| `POST` | `/v1/instances/:id/stop` | Stop instance |
| `POST` | `/v1/instances/:id/restart` | Restart instance |
| `POST` | `/v1/instances/:id/ports` | Publish a container port on the node public IP (high host port) |
| `DELETE` | `/v1/instances/:id/ports/:hostPort` | Remove a published service port |
| `POST` | `/v1/instances/:id/routes` | Add an HTTP site `{label, originPort}` → `{label}-{hostname}.nairacloud.xyz` |
| `PATCH` | `/v1/instances/:id/routes/:label` | Change a site's origin port |
| `DELETE` | `/v1/instances/:id/routes/:label` | Remove a site (instance must keep ≥1) |
| `POST` | `/v1/instances/:id/domains` | Attach a custom hostname (optional `routeLabel`; DNS must point at the node IP) |
| `DELETE` | `/v1/instances/:id/domains/:domain` | Detach a custom hostname |
| `PATCH` | `/v1/instances/:id/web-origin` | Alias: set origin port for the default `web` site |
| `POST` | `/v1/instances/:id/rebuild` | Rebuild instance with a new image |
| `POST` | `/v1/instances/:id/active-users` | Report monthly active users for metered billing |
| `POST` | `/v1/instances/:id/resources` | Rank up billed CPU/RAM/storage above the plan (totals) |
| `GET` | `/v1/instances/:id/payment-status` | Poll payment status while CREATING |
| `POST` | `/v1/instances/:id/verify-payment` | Manual payment verification |
| `POST` | `/v1/instances/:id/recovery/start` | Start cluster password recovery (OTP + cluster question) |
| `POST` | `/v1/instances/:id/recovery/verify` | Verify OTP and set a new root password |
| `POST` | `/v1/instances/password-reset-all` | Admin: mass password reset for all instances |
| `POST` | `/v1/instances/restart-all` | Admin: restart all instances |
| `DELETE` | `/v1/instances/:id` | Delete instance |
| `GET` | `/v1/instances/:id/metrics` | Instance metrics |
| `GET` | `/v1/instances/:id/console-token` | Get console WebSocket token |

---

## Plans (`/v1/plans`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/plans` | List available plans |
| `GET` | `/v1/plans/:id` | Get plan details |

---

## Pricing (`/v1/pricing`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/pricing/quote` | Public estimate from active users, traffic, and compute; recommends the cheapest fitting plan. Rank-up uses `cpu` / `ramGb` / `storageGb` against plan overage rates. |

---

## SSH Keys (`/v1/ssh-keys`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/ssh-keys` | Add SSH key |
| `GET` | `/v1/ssh-keys` | List SSH keys |
| `DELETE` | `/v1/ssh-keys/:id` | Delete SSH key |

---

## API Keys (`/v1/api-keys`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/api-keys` | Create API key |
| `GET` | `/v1/api-keys` | List API keys |
| `DELETE` | `/v1/api-keys/:id` | Delete API key |

---

## Billing (`/v1/billing`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/billing/wallet` | Get wallet balance |
| `POST` | `/v1/billing/wallet/fund` | Fund wallet |
| `POST` | `/v1/billing/wallet/verify` | Verify funding |
| `POST` | `/v1/billing/checkout` | Create checkout session |
| `POST` | `/v1/billing/webhooks/paystack` | Paystack webhook |
| `GET` | `/v1/billing/subscriptions` | List subscriptions |
| `PATCH` | `/v1/billing/subscriptions/:id` | Update subscription |
| `GET` | `/v1/billing/invoices` | List invoices |
| `GET` | `/v1/billing/invoices/:id` | Invoice details |
| `GET` | `/v1/billing/invoices/:id/pdf` | Download invoice PDF |
| `GET` | `/v1/billing/payment-methods` | List payment methods |
| `POST` | `/v1/billing/payment-methods` | Add payment method |
| `DELETE` | `/v1/billing/payment-methods/:id` | Delete payment method |

---

## Support (`/v1/support`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/support` | Create ticket |
| `GET` | `/v1/support` | List tickets |
| `GET` | `/v1/support/:id` | Get ticket details |
| `POST` | `/v1/support/:id/reply` | Reply to ticket |
| `POST` | `/v1/support/:id/messages` | Add message to ticket |
| `PATCH` | `/v1/support/:id` | Update ticket |

---

## CS Agent (`/v1/cs-agent`) — *nc_agent_ key*

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/cs-agent/customers` | Lookup customer by `?email=` or `?id=` |
| `GET` | `/v1/cs-agent/customers/:id` | Customer account summary |

Admin key management: `POST|GET /v1/admin/cs-agent-keys`, `DELETE /v1/admin/cs-agent-keys/:id`.

---

## Referrals (`/v1/referrals`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/referrals` | Get referral info |

---

## Usage (`/v1/usage`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/usage/summary` | Usage summary |
| `GET` | `/v1/usage/history` | Usage history |
| `GET` | `/v1/usage/series` | Time-bucketed CPU/RAM/disk/network series |
| `GET` | `/v1/usage/health` | Fleet + nested service health |
| `GET` | `/v1/usage/billing-estimate` | Next renewal quote: plan base + resource rank-up + traffic + MAU |

See [`backend/docs/PRICING.md`](./backend/docs/PRICING.md) for the pay-as-you-use formula.

---

## Internal / Node Agent (`/v1/internal`) — *Node agent only*

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/internal/nodes/register` | Register node |
| `POST` | `/v1/internal/nodes/:id/heartbeat` | Node heartbeat |
| `POST` | `/v1/internal/nodes/:id/metrics` | Submit metrics |
| `POST` | `/v1/internal/jobs/:jobId/ack` | Acknowledge job |
| `POST` | `/v1/internal/jobs/:jobId/complete` | Complete job |
| `POST` | `/v1/internal/jobs/:jobId/fail` | Fail job |

---

## Status Page (`/v1/status-page`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/status-page/status` | System status |
| `GET` | `/v1/status-page/incidents` | Incidents |
| `GET` | `/v1/status-page/stats` | Stats |

---

## Health (`/health`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | Service info; entry point for uptime probes |
| `GET` | `/health` | Health check (liveness probe) |
| `GET` | `/ready` | Readiness check |

---

## SSH Keys (`/v1/ssh-keys`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/ssh-keys` | Add SSH key |
| `GET` | `/v1/ssh-keys` | List SSH keys |
| `DELETE` | `/v1/ssh-keys/:id` | Delete SSH key |

---

## API Keys (`/v1/api-keys`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/v1/api-keys` | Create API key |
| `GET` | `/v1/api-keys` | List API keys |
| `DELETE` | `/v1/api-keys/:id` | Delete API key |

---

## Referrals (`/v1/referrals`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/referrals` | Get referral info |

---

## Usage (`/v1/usage`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/v1/usage/summary` | Usage summary |
| `GET` | `/v1/usage/history` | Usage history |
| `GET` | `/v1/usage/series` | Time-bucketed CPU/RAM/disk/network series |
| `GET` | `/v1/usage/health` | Fleet + nested service health |
| `GET` | `/v1/usage/billing-estimate` | Next renewal quote: plan base + resource rank-up + traffic + MAU |

---

## WebSocket (`wss://api.nairacloud.xyz/ws`)

| Event | Direction | Description |
|-------|-----------|-------------|
| `connect` | Client → Server | Authenticate with `nc_access` cookie |
| `node.probe.progress` | Server → Client | Real-time probe progress |
| `instance.status.changed` | Server → Client | Instance status updates |
| `alert.new` | Server → Client | Alert notifications |

---

## Frontend Admin Routes (`https://admin.nairacloud.xyz`)

| Route | Description |
|-------|-------------|
| `/` | Dashboard |
| `/nodes` | Nodes list (with probe progress) |
| `/nodes/:id` | Node detail |
| `/instances` | Instances list |
| `/instances/:id` | Instance detail |
| `/payments` | Billing |
| `/ssh-keys` | SSH keys |
| `/settings` | Settings |

---

## Groq AI Agent (Admin Frontend)

- **Command Palette:** `⌘K` (global shortcut)
- **Chat Widget:** Floating chat on `/nodes` page
- **API Endpoint:** `POST /api/groq` (proxied via admin frontend)
- **Model:** `openai/gpt-oss-20b`
- **Features:** Command palette with shortcuts, floating chat widget on `/nodes` page, proactive AI agent

---

## WebSocket Events (`wss://api.nairacloud.xyz/ws`)

| Event | Direction | Description |
|-------|-----------|-------------|
| `connect` | Client → Server | Authenticate with `nc_access` cookie |
| `node.probe.progress` | Server → Client | Real-time probe progress |
| `instance.status.changed` | Server → Client | Instance status updates |
| `alert.new` | Server → Client | Alert notifications |

---

## Admin API Probe Progress Events

The probe endpoint (`POST /v1/admin/nodes/probe`) emits real-time events via WebSocket:

| Step | Description |
|------|-------------|
| `connecting` | Connecting via SSH |
| `connected` | SSH connected |
| `exec` | Executing command |
| `output` | Command output received |
| `docker-detected` | Docker detected |
| `docker-ps` | Listing Docker containers |
| `docker-ps-done` | Docker containers listed |
| `complete` | Probe complete |

---

## Admin Frontend Routes (`https://admin.nairacloud.xyz`)

| Route | Description |
|-------|-------------|
| `/` | Dashboard |
| `/nodes` | Nodes list (with probe progress) |
| `/nodes/:id` | Node detail |
| `/instances` | Instances list |
| `/instances/:id` | Instance detail |
| `/payments` | Billing |
| `/ssh-keys` | SSH keys |
| `/settings` | Settings |

---

## Global Authentication

All endpoints (except `/v1/health/*`, `/v1/auth/*`, and public routes) require authentication via the `nc_access` cookie (JWT), `Authorization: Bearer nc_live_…`, partner `nc_partner_…`, or CS-agent `nc_agent_…` (with customer context headers — see `backend/docs/CS_AGENT.md`). The cookie is set on the `.nairacloud.xyz` domain and shared across subdomains.

**Cookie attributes:**
- `HttpOnly: true`
- `Secure: true`
- `SameSite: Lax`
- `Domain: .nairacloud.xyz`

---

**Generated:** 2026-09-21
**API Version:** v1
