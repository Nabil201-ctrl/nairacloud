# NairaCloud Customer Service AI (n8n) — API guide

Phase 1 reuses the existing `/v1` control-plane API. Do **not** invent parallel `/api/v1/...` facades.

| | |
|---|---|
| **Base URL** | `https://api.nairacloud.xyz` |
| **OpenAPI** | `https://api.nairacloud.xyz/openapi.json` |
| **Path prefix** | `/v1` (not `/api/v1`) |
| **Resource name** | **instances** (not `vps`) |

---

## Authentication

Use a **CS agent service key** (`nc_agent_…`), not a customer `nc_live_` key and not a SUPPORT JWT.

| Header | Required | Purpose |
|--------|----------|---------|
| `Authorization: Bearer nc_agent_…` | Yes | Authenticate the n8n / CS bot |
| `X-NairaCloud-Customer-Id` | One of id/email* | Scope the call to that customer |
| `X-NairaCloud-Customer-Email` | One of id/email* | Same, by email (case-insensitive) |

\*Customer context is **required** on all customer-scoped `/v1` routes. It is **not** required for:

- `GET /v1/cs-agent/customers` (lookup)
- `GET /v1/cs-agent/customers/:id` (summary)
- Public routes (`/v1/plans`, `/v1/public/*`)

When customer context is present, the API acts as that customer for ownership checks (`userId` matches). Audit logs record `authMethod=agent_key`, `agentKeyId`, and the customer id/email.

### Create a key (admin)

```http
POST /v1/admin/cs-agent-keys
Authorization: Bearer <admin session>
Content-Type: application/json

{ "name": "n8n-production" }
```

Response includes the raw `key` **once**. Store it in n8n credentials.

Optional bootstrap: set env `CS_AGENT_API_KEY=nc_agent_…` on the API host (prefer DB keys for rotation).

List / revoke: `GET|DELETE /v1/admin/cs-agent-keys`, `DELETE /v1/admin/cs-agent-keys/:id`.

---

## Suggested request flow

1. Customer messages support → extract email (or known customer id).
2. `GET /v1/cs-agent/customers?email=user@example.com` → get `id`, `status`, `activeServices`.
3. Subsequent tools send `X-NairaCloud-Customer-Id: <id>` with the agent key.
4. Call the mapped `/v1` endpoints below.

---

## Collaborator request map (phase 1)

External bot / n8n teams often ask for a dedicated `/api/v1/customers|vps|…` surface. **Reuse these existing routes instead.**

| Requested capability | Existing endpoint |
|----------------------|-------------------|
| Customer details / account status / active services | `GET /v1/cs-agent/customers?email=` or `?id=` · `GET /v1/cs-agent/customers/:id` · then `GET /v1/users/me` with customer header |
| List VPS | `GET /v1/instances` |
| VPS details (id, hostname, IP, plan, CPU/RAM/storage, OS, location) | `GET /v1/instances/:id` — includes `plan`, `node.region`, `image`, `usage` |
| VPS status (running/stopped/error) | `GET /v1/instances/:id` → `status` · live: `GET /v1/instances/:id/health` |
| Resource usage (CPU, RAM, disk, bandwidth) | `GET /v1/instances/:id/metrics?range=1h\|24h\|7d` or `usage` on instance · account: `GET /v1/usage/summary` |
| Uptime | `uptimeSeconds` on `GET /v1/instances/:id` when `RUNNING` (approx. since last status update) |
| Customer invoices | `GET /v1/billing/invoices` |
| Invoice details | `GET /v1/billing/invoices/:id` |
| Billing / payment / renewal | `GET /v1/billing/subscriptions` · `GET /v1/billing/wallet` |
| Available plans (price, cycle, specs, locations, OS) | `GET /v1/plans` · `GET /v1/plans/:id` — includes `billingCycle`, `osOptions`, `locations`, `bandwidth` |
| Infrastructure status / incidents | `GET /v1/public/status` · `GET /v1/public/incidents` |
| Create support ticket | `POST /v1/support` |
| List / get tickets | `GET /v1/support` · `GET /v1/support/:id` |
| Reply to ticket | `POST /v1/support/:id/reply` or `…/messages` |

Envelope: `{ success: true, data }` / `{ success: false, error: { code, message } }`.

### Example n8n HTTP Request headers

```http
Authorization: Bearer nc_agent_xxxxxxxx
X-NairaCloud-Customer-Id: <customer_user_id>
Content-Type: application/json
```

### Example bodies

**Create ticket** — `POST /v1/support`

```json
{
  "category": "technical",
  "subject": "VPS unreachable",
  "body": "Cannot SSH since 10:00 WAT. Instance id nc-…"
}
```

Categories include: `billing`, `technical`, `network`, `abuse`, `account` (and related support categories in the API).

**Reply** — `POST /v1/support/:id/reply`

```json
{
  "message": "We rebooted the instance; please try SSH again."
}
```

---

## Phase-1 write policy

With `nc_agent_` auth, **mutating** calls are limited to support ticket create/reply.  
Start/stop/reboot/rebuild, wallet fund, checkout, password change, etc. return `403 AGENT_ACTION_NOT_ALLOWED` until dedicated audited action endpoints ship.

Root passwords are never returned to the CS agent (`revealSecrets` off for `agent_key`).

---

## Phase 2 (later)

Controlled VPS actions (reboot / start / stop / reset password) will use **dedicated audited agent endpoints**. Human instance action routes already exist (`POST /v1/instances/:id/start|stop|restart|…`) but stay blocked for agent keys until then.

---

## Security checklist for n8n

- Store the agent key in n8n credentials; never log the raw secret.
- Always set customer context from verified ticket/email identity before calling instance/billing tools.
- Rely on ownership checks: requesting another customer’s VPS id returns `404`.
- Default throttle: 60 requests / 60 seconds per client.
- Audit trail: admin `GET /v1/admin/audit-logs` includes agent key metadata on audited actions.

---

## Quick curl examples

```bash
# Lookup
curl -sS -H "Authorization: Bearer $CS_AGENT_KEY" \
  "https://api.nairacloud.xyz/v1/cs-agent/customers?email=user@example.com"

# Instances for that customer
curl -sS \
  -H "Authorization: Bearer $CS_AGENT_KEY" \
  -H "X-NairaCloud-Customer-Id: $CUSTOMER_ID" \
  "https://api.nairacloud.xyz/v1/instances"

# Create ticket
curl -sS -X POST \
  -H "Authorization: Bearer $CS_AGENT_KEY" \
  -H "X-NairaCloud-Customer-Id: $CUSTOMER_ID" \
  -H "Content-Type: application/json" \
  -d '{"category":"technical","subject":"VPS unreachable","body":"Cannot SSH since 10:00 WAT"}' \
  "https://api.nairacloud.xyz/v1/support"
```

## Related

- Metys / ScoutBee + IPA hosting on NairaCloud: [`METYS_SCOUTBEE.md`](./METYS_SCOUTBEE.md)
- Platform endpoints overview: repo [`ENDPOINTS.md`](../../ENDPOINTS.md)
- Security notes: [`SECURITY.md`](./SECURITY.md)
