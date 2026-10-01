# Frontend ↔ backend integration

Base URL (dev): `http://localhost:3000`  
Base URL (prod): `https://api.nairacloud.xyz`  
OpenAPI: `GET /openapi.json` · Swagger UI: `GET /docs`  
Prefix: `/v1` for all customer/admin routes.

## CORS

Set `CORS_ORIGINS` to the exact SPA origins (comma-separated), e.g.

```
CORS_ORIGINS=https://www.nairacloud.xyz,https://nairacloud.xyz,https://admin.nairacloud.xyz,https://app.nairacloud.xyz
FRONTEND_URL=https://www.nairacloud.xyz
COOKIE_DOMAIN=.nairacloud.xyz
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
```

Local dev:

```
CORS_ORIGINS=http://localhost:3001,http://localhost:3003
FRONTEND_URL=http://localhost:3001
COOKIE_DOMAIN=
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
```

`COOKIE_DOMAIN=.nairacloud.xyz` is required so the SPA on `www.nairacloud.xyz` can read the non-httpOnly `nc_csrf` cookie set by `api.nairacloud.xyz`.

The API enables `credentials: true`. The SPA **must** use:

```ts
fetch(url, { credentials: 'include', headers });
axios.create({ withCredentials: true });
```

## Auth (browser)

1. `POST /v1/auth/signup` `{ email, password, name? }` → email OTP (6 digits, 10 min).
2. `POST /v1/auth/verify-email` `{ email, otp }`.
3. `POST /v1/auth/login` `{ email, password }`.

Login sets three cookies:

| Cookie       | httpOnly | Purpose             |
| ------------ | -------- | ------------------- |
| `nc_access`  | yes      | JWT access, 15 min  |
| `nc_refresh` | yes      | JWT refresh, 7 days |
| `nc_csrf`    | **no**   | Double-submit CSRF  |

On every mutating request (`POST/PATCH/PUT/DELETE`) send:

```
X-CSRF-Token: <value of nc_csrf cookie>
```

When a call returns `401` with `error.code = UNAUTHORIZED`, call `POST /v1/auth/refresh` (cookies only, no body) then retry. Logout: `POST /v1/auth/logout`.

`GET /v1/auth/me` and `GET /v1/users/me` return the current user (`id, email, name, role, status, orgId, twoFactorEnabled`).

Do **not** store JWTs in `localStorage`. Cookies are the session.

## Auth (programmatic / mobile)

`Authorization: Bearer nc_live_<secret>` — CSRF is skipped. Raw key is shown **once** from `POST /v1/api-keys`.

JWT Bearer is also accepted as a fallback to the access cookie.

## Error envelope

```json
{
  "success": false,
  "error": { "code": "NO_CAPACITY", "message": "...", "details": {} },
  "requestId": "..."
}
```

Success:

```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 1 },
  "requestId": "..."
}
```

Stable codes the UI should switch on: `UNAUTHORIZED`, `FORBIDDEN`, `CSRF_REJECTED`, `EMAIL_UNVERIFIED`, `INVALID_CREDENTIALS`, `OTP_INVALID`, `OTP_EXPIRED`, `NO_CAPACITY`, `PAYMENT_REQUIRED`, `ALREADY_PAID`, `INVALID_SIGNATURE`, `RATE_LIMITED`, `HOSTNAME_TAKEN`, `SUSPENDED`, `NOT_RUNNING`.

## Pagination

`?page=1&limit=20` on list endpoints. Read `meta`.

## Wallet fund

```
POST /v1/billing/wallet/fund    { amount }   // NGN, min 1000 → { checkoutUrl, reference }
POST /v1/billing/wallet/verify  { reference } → { status: SUCCESS|PENDING, balance? }
GET  /v1/billing/wallet
```

Return URL: `/billing/wallet-callback?reference=…`. Poll verify while `PENDING` (bank transfer / USSD). Redirect is never success.

## Instance create + pay

```
POST /v1/instances          { planId, image, sshKeyId, hostname?, payWith?: 'wallet'|'checkout' }
POST /v1/billing/checkout   { instanceId }  → { authorization_url, reference, publicKey }
```

- `payWith: 'wallet'` (default): on success `next.action=provisioning`; on insufficient funds `next.action=fund_required` (no `instanceId`) — fund then re-POST.
- `payWith: 'checkout'`: persists unpaid CREATING + `next.action=checkout` + `instanceId` → call checkout.

Open `authorization_url` (or Paystack Popup with `publicKey` + `access_code`). On return to `/billing/callback`, **poll** `GET /v1/instances/:id` until `status` leaves `CREATING` (or `WAITLISTED` / `ERROR`). Do not mark paid from the query string.

Free plan skips checkout and enqueues provisioning immediately.

Images: `ubuntu-22.04` | `ubuntu-24.04` | `debian-12` | `almalinux-9`.

## Realtime

Socket.IO namespace `/ws` on `WS_PORT` (dev `http://localhost:3002`).

Handshake: `{ auth: { token } }` using the access JWT **or** send cookies.

Join is automatic (`user:{id}`; admins also join `admin`).

| Event                            | Payload                  |
| -------------------------------- | ------------------------ |
| `instance.status.changed`        | `{ instanceId, status }` |
| `instance.provisioning.progress` | `{ instanceId, step }`   |
| `alert.new`                      | `{ alert }`              |
| `node.status.changed`            | admin only               |

Console:

```
GET  /v1/instances/:id/console-token   → { token, expiresIn }
emit console.subscribe { instanceId, token }
```

Token TTL is 60 seconds.

## Public (no auth)

- `GET /v1/plans`
- `GET /v1/public/status` (30s cache)
- `GET /v1/public/incidents`
- `GET /v1/public/stats` — `{ activeInstances, customers, onlineNodes }`

## Admin

All `/v1/admin/*` require `role=ADMIN`. Same cookie session; CSRF still required.

## Suggested client

Generate a typed client from `/openapi.json` (openapi-typescript, orval, hey-api). Point the generator at the running API or a dumped `openapi.json`.
