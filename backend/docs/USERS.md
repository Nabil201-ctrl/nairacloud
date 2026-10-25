# Users

User-related endpoints in the control plane live under `POST https://api.nairacloud.xyz/users`. All requests require a valid session cookie (`nc_access`) or an API key (`Authorization: Bearer nc_live_<secret>`), and are audited in the audit log.

---

## User model

| Field | Type | Notes |
|---|---|---|
| `id` | string | MongoDB `_id` |
| `email` | string | Unique, verified after signup |
| `name` | string \- nullable | Display name, editable |
| `status` | string | One of the user statuses below |
| `authMethod` | 'jwt' \- 'api_key' | How the current session authenticated |
| `orgId` | string | Organization ID (from the JWT payload) |
| `twoFactorEnabled` | boolean | 2FA flag on the `User` document |

### Roles

| Role | Description |
|---|---|
| `CUSTOMER` | Regular paying user |
| `ADMIN` | Platform admin |
| `SUPPORT` | Support staff |

### User statuses

| Status | Meaning |
|---|---|
| `PENDING_VERIFICATION` | Account created, email OTP not yet verified |
| `ACTIVE` | Normal usable account |
| `SUSPENDED` | Temporarily disabled (admin action / abuse hold) |
| `TERMINATED` | Permanently disabled (admin action) |
| `DELETED` | User-initiated soft delete — removed from queries |

An account in `SUSPENDED` or `TERMINATED` cannot authenticate (`POST /v1/auth/login` rejects it). `PENDING_VERIFICATION` accounts may authenticate only after email verification.

### Acceptable Use Policy

What you can and cannot run on your instances — written in plain English, with Nigerian-developer examples, and with the consequences stated once.

See **`docs/ACCEPTABLE_USE.md`**.

### Organization membership

The JWT carries `role` (`CUSTOMER` / `ADMIN` / `SUPPORT`) and `orgId`. An `admin` user (`role === 'ADMIN'`) may operate on any resource. On console attach (`console.subscribe`) a non-admin may only join `console:<instanceId>` for their own instance; admins may attach to any instance.

---

## Endpoints

### Get current user

```http
GET https://api.nairacloud.xyz/v1/users/me
```

```http
GET https://api.nairacloud.xyz/v1/auth/me
```

Either endpoint returns the current user object:

```json
{
  "id": "…",
  "email": "you@example.com",
  "name": "Your name",
  "role": "CUSTOMER",
  "status": "ACTIVE",
  "orgId": "org_xxx"
}
```

Use `/v1/auth/me` during auth flow (before the session cookie is fully established) and `/v1/users/me` from the dashboard.

### Update profile

```http
PATCH https://api.nairacloud.xyz/v1/users/me
Content-Type: application/json

{ "name": "New display name" }
```

Fields:

- `name` (optional, string, 1–80 chars)

Returns the updated user object. Action audited as `user.update`.

### Change password

```http
PATCH https://api.nairacloud.xyz/v1/users/me/password
Content-Type: application/json

{
  "currentPassword": "…",
  "newPassword": "…"
}
```

Password rules:

- Minimum 8 characters, maximum 128
- Must contain at least one letter and one digit

On success the password hash is rotated (Argon2 with project salts); on failure:

| Error | Meaning |
|---|---|
| `NOT_FOUND` | User not found |
| `INVALID_CREDENTIALS` | `currentPassword` did not match the stored Argon2 hash |

Action audited as `user.password_change`.

### Delete account

```http
DELETE https://api.nairacloud.xyz/v1/users/me
```

Soft-delete: the account status moves to `DELETED` and is excluded from normal queries. The request **fails** if any instance is still active:

| Error | Meaning |
|---|---|
| `HAS_ACTIVE_INSTANCES` | Delete or cancel all instances before deleting your account |

Action audited as `user.delete`.

### Notification settings

#### Get

```http
GET https://api.nairacloud.xyz/v1/users/me/notifications-settings
```

Returns the user's notification settings document (created via upsert on first read if absent):

```json
{
  "_id": "…",
  "userId": "…",
  "emailInstanceAlerts": true,
  "emailBillingAlerts": false,
  "emailMarketing": false,
  "inAppAlerts": true
}
```

#### Update

```http
PATCH https://api.nairacloud.xyz/v1/users/me/notifications-settings
Content-Type: application/json

{
  "emailInstanceAlerts": true,
  "emailBillingAlerts": true,
  "emailMarketing": false,
  "inAppAlerts": true
}
```

All four fields are optional booleans:

- `emailInstanceAlerts` — provisioning, capacity and resource usage alerts for your instances
- `emailBillingAlerts` — invoice, payment and wallet balance notifications
- `emailMarketing` — product updates and newsletters (opt-out only)
- `inAppAlerts` — banner/push-style alerts shown in the dashboard

Returns the updated notification settings document.

---

## Session-related notes

- Login sets three httpOnly cookies: `nc_access` (JWT access, 15 min), `nc_refresh` (JWT refresh, 7 days), `nc_csrf` (double-submit CSRF token).
- On `401 UNAUTHORIZED` during a mutating request, retry with `POST /v1/auth/refresh` (cookies only, no body) before giving up.
- `GET /v1/auth/me` and `GET /v1/users/me` return the current user without a CSRF requirement.
- Never store the JWT in `localStorage`; the session is cookie-based — use `credentials: 'include'` for all requests.
- Programmatic clients skip CSRF by using an API key: `Authorization: Bearer nc_live_<secret>`, created at `POST /v1/api-keys` and shown once.
