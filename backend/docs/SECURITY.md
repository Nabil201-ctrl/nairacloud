# Security (MVP gate)

- **Passwords:** argon2id.
- **Session:** JWT access + refresh in httpOnly cookies (`Secure` + `SameSite` from env). CSRF double-submit via `nc_csrf` + `X-CSRF-Token`.
- **OTP:** 6 digits, 10 min, Redis. Attempt capped.
- **Login lockout:** per-email and per-IP.
- **Signup abuse:** 5 signups / IP / hour.
- **Paystack:** `x-paystack-signature` HMAC SHA512. Idempotent `reference`. Frontend success is ignored.
- **RBAC:** `CUSTOMER | SUPPORT | ADMIN` on every controller. Admin mutations write `AuditLog`.
- **API keys:** `nc_live_` prefix, argon2 hash at rest, raw shown once.
- **CS agent keys:** `nc_agent_` prefix for n8n / Customer Service AI. Calls require `X-NairaCloud-Customer-Id` or `X-NairaCloud-Customer-Email` (except `/v1/cs-agent/customers*`). Ownership is enforced as that customer; audit logs record the agent key. See `docs/CS_AGENT.md`.
- **Validation:** `class-validator` whitelist + forbid non-whitelisted.
- **Secrets:** env only. Never ship Paystack secret, JWT secrets, or agent HMAC to the SPA (`PAYSTACK_PUBLIC_KEY` is the only publishable billing key).
- **Agent:** HMAC-SHA256 (`X-Timestamp`, `X-Signature`) over `timestamp+METHOD+path+body`. Optional mTLS (`AGENT_TLS_CERT/KEY`, `AGENT_MTLS_ENABLED`).
- **SMTP 25:** the agent applies an iptables `FORWARD --dport 25 DROP` rule per managed container at create/start (idempotent, re-applied on agent restart, removed on delete). Inbound is forwarded only on the instance's SSH port.
- **Abuse:** per-instance usage (agent docker-stats) → 5-min scan flags sustained ≥90% CPU as an `AbuseCase`; admin resolves with instance/account suspension or termination (data deleted after 14 days). No automated suspensions.
- **Backups:** nightly `mongodump` / Atlas backups to S3-compatible storage (see DEPLOYMENT). Off-node.
- **Headers:** Helmet. Pino redacts `authorization` and `cookie`.
- **2FA:** `User.twoFactorEnabled` reserved; not implemented in MVP.
