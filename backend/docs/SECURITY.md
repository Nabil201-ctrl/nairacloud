# Security (MVP gate)

- **Passwords:** argon2id.
- **Session:** JWT access + refresh in httpOnly cookies (`Secure` + `SameSite` from env). CSRF double-submit via `nc_csrf` + `X-CSRF-Token`.
- **OTP:** 6 digits, 10 min, Redis. Attempt capped.
- **Login lockout:** per-email and per-IP.
- **Signup abuse:** 5 signups / IP / hour.
- **Paystack:** `x-paystack-signature` HMAC SHA512. Idempotent `reference`. Frontend success is ignored.
- **RBAC:** `CUSTOMER | SUPPORT | ADMIN` on every controller. Admin mutations write `AuditLog`.
- **API keys:** `nc_live_` prefix, argon2 hash at rest, raw shown once.
- **Validation:** `class-validator` whitelist + forbid non-whitelisted.
- **Secrets:** env only. Never ship Paystack secret, JWT secrets, or agent HMAC to the SPA (`PAYSTACK_PUBLIC_KEY` is the only publishable billing key).
- **Agent:** HMAC-SHA256 (`X-Timestamp`, `X-Signature`) over `timestamp+METHOD+path+body`. Optional mTLS (`AGENT_TLS_CERT/KEY`, `AGENT_MTLS_ENABLED`).
- **SMTP 25:** default firewall template flag `firewall.block_smtp_25` (applied by the agent image).
- **Backups:** nightly `mongodump` / Atlas backups to S3-compatible storage (see DEPLOYMENT). Off-node.
- **Headers:** Helmet. Pino redacts `authorization` and `cookie`.
- **2FA:** `User.twoFactorEnabled` reserved; not implemented in MVP.
