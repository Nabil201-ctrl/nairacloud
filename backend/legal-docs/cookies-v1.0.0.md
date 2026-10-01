# Cookie Policy

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. What Are Cookies

Cookies are small text files stored on your device (computer, phone, tablet) when you visit our website. They enable functionality, security, analytics, and personalization. Similar technologies include localStorage, sessionStorage, IndexedDB, and tracking pixels — this Policy covers all.

**Legal Basis**: GDPR ePrivacy Directive (2002/58/EC as amended), NDPR Sec. 2.8, Nigerian Cybercrimes Act 2015.

## 2. Consent Management

### 2.1 Essential Cookies (No Consent Required)
Strictly necessary for Service operation (Art. 5.3 ePrivacy, GDPR Art. 6.1.b/f). Cannot be disabled via banner.

### 2.2 Optional Cookies (Consent Required)
Analytics, preferences, marketing. **Default: OFF**. You must opt-in via cookie banner or Dashboard → Privacy Settings.

### 2.3 Consent Records
We log: timestamp, IP (hashed), user agent, categories accepted, banner version. Retained 13 months (GDPR accountability).

### 2.4 Withdrawing Consent
Anytime via:
- Dashboard → Privacy Settings → Cookies
- Cookie banner "Reject All" / "Manage"
- Browser settings (deletes cookies, prevents future)

Withdrawal does not affect prior processing lawfulness.

## 3. Cookie Categories

### 3.1 Essential (Strictly Necessary)

| Name | Purpose | Duration | Scope | Attributes |
|------|---------|----------|-------|------------|
| `nc_access` | JWT access token for API authentication | 15 min | `api.nairacloud.xyz`, `nairacloud.xyz` | `HttpOnly; Secure; SameSite=Lax; Path=/` |
| `nc_refresh` | Refresh token for session persistence | 30 days | `api.nairacloud.xyz`, `nairacloud.xyz` | `HttpOnly; Secure; SameSite=Lax; Path=/` |
| `nc_csrf` | CSRF token for state-changing requests | Session | `nairacloud.xyz` | `HttpOnly; Secure; SameSite=Strict; Path=/` |
| `__Host-session` | Server-side session ID (fallback) | Session | `nairacloud.xyz` | `HttpOnly; Secure; SameSite=Lax; Path=/; Prefix=__Host-` |

**Why Essential**: Without these, you cannot log in, maintain sessions, or securely use the dashboard/API.

### 3.2 Analytics (Optional — Consent Required)

| Name | Provider | Purpose | Duration | Data Collected |
|------|----------|---------|----------|----------------|
| `posthog` | PostHog (self-hosted option) | Product analytics: feature usage, funnels, errors | 1 year | Pseudonymous ID, event names, timestamps, page URLs, referrer, device/browser info (no PII) |
| `_ga`, `_gid` | Google Analytics (if enabled) | Web analytics | 2 years / 24h | Pseudonymous ID, pages, events |

**PostHog Configuration**:
- Hosted on EU infrastructure (optional self-hosted)
- IP anonymization enabled
- No session replay by default
- Data Processing Agreement in place (SCCs)
- Opt-out: Dashboard → Privacy Settings or `posthog.opt_out_capturing()`

### 3.3 Preferences (Optional — Consent Required)

| Name | Purpose | Duration |
|------|---------|----------|
| `theme` | UI theme (light/dark/system) | 1 year |
| `language` | Preferred language | 1 year |
| `sidebar_collapsed` | Dashboard UI state | Session |

Stored in `localStorage` (not cookies) — no network transmission.

### 3.4 Marketing (Not Currently Used)

We do not use advertising/marketing cookies (no Google Ads, Meta Pixel, etc.). If added, will require explicit consent.

## 4. Cookie Details Table

| Cookie | Type | Category | Duration | Lawful Basis | Controller |
|--------|------|----------|----------|--------------|------------|
| nc_access | HTTP Cookie | Essential | 15 min | Contract (Art. 6.1.b) | NairaCloud |
| nc_refresh | HTTP Cookie | Essential | 30 days | Contract (Art. 6.1.b) | NairaCloud |
| nc_csrf | HTTP Cookie | Essential | Session | Legitimate Interest (Art. 6.1.f) | NairaCloud |
| __Host-session | HTTP Cookie | Essential | Session | Contract (Art. 6.1.b) | NairaCloud |
| posthog | HTTP Cookie | Analytics | 1 year | Consent (Art. 6.1.a) | NairaCloud / PostHog |
| theme | localStorage | Preferences | 1 year | Consent (Art. 6.1.a) | NairaCloud |
| language | localStorage | Preferences | 1 year | Consent (Art. 6.1.a) | NairaCloud |

## 5. Cross-Domain & Third-Party Context

### 5.1 Our Domains
- `nairacloud.xyz` (marketing, dashboard)
- `api.nairacloud.xyz` (API, docs)
- `app.nairacloud.xyz` (dashboard app — if separate)

Cookies set with `Domain=.nairacloud.xyz` (shared) or specific subdomain.

### 5.2 Third-Party Services (No Third-Party Cookies)
| Service | Purpose | Cookies Set By Us? | Data Shared |
|---------|---------|-------------------|-------------|
| Paystack | Payments | No (redirect) | Payment ref only |
| SendGrid | Email tracking | No | Email open/click (pseudonymous) |
| Sentry | Error tracking | No | Error context (no PII) |

**We do not allow**: ad networks, social pixels, third-party analytics cookies on our domains.

## 6. Managing Cookies

### 6.1 Cookie Banner (First Visit)
- **Accept All**: Enables analytics + preferences
- **Reject All**: Only essential cookies
- **Manage**: Granular toggles per category
- **Banner**: Reappears annually or on policy change

### 6.2 Browser Controls
- **Chrome**: Settings → Privacy → Cookies
- **Firefox**: Options → Privacy → Cookies
- **Safari**: Preferences → Privacy
- **Edge**: Settings → Cookies

Blocking essential cookies breaks login, dashboard, API access.

### 6.3 Dashboard Controls
Settings → Privacy → Cookies:
- Toggle analytics (PostHog)
- Toggle preferences
- View consent log
- "Delete All Cookies" button (logs you out)

### 6.4 API Opt-Out Header
Send `X-Cookie-Consent: essential-only` to suppress optional cookie setting on API responses.

## 7. Security Attributes

All HTTP cookies use:
- `Secure` — HTTPS only (enforced via HSTS)
- `HttpOnly` — No JavaScript access (XSS protection)
- `SameSite` — `Lax` (essential) or `Strict` (CSRF); prevents CSRF
- `__Host-` prefix — Requires Secure, Path=/, no Domain (stricter)

## 8. Data Processing & Transfers

| Cookie | Personal Data? | Transfer | Safeguard |
|--------|----------------|----------|-----------|
| nc_access/nc_refresh | Yes (user ID in JWT) | Nigeria, EU (MongoDB) | Encryption, SCCs |
| nc_csrf | No (random token) | Nigeria | — |
| posthog | Pseudonymous ID | US (PostHog) / EU (self-hosted) | SCCs + UK Addendum |
| theme/language | No | Local only | — |

## 9. Retention & Deletion

| Category | Max Retention | Deletion Trigger |
|----------|---------------|------------------|
| Essential | Per duration above | Logout, expiry, account deletion |
| Analytics | 13 months (PostHog default) | Consent withdrawal, account deletion |
| Preferences | 1 year | Consent withdrawal, manual clear |

**Account Deletion**: All cookies purged within 30 days (grace period for recovery).

## 10. Children

Services not for under 18. No cookies knowingly set for children. If detected, purged immediately.

## 11. Changes

Material changes: 30-day notice via banner + email. Version history: nairacloud.xyz/legal/history.

## 12. Compliance References

- **GDPR**: Art. 4(1), 6, 7, 12-22, 30, 32, 33, 35; Recitals 30, 32, 33
- **ePrivacy Directive**: Art. 5.3 (consent), Art. 13 (information)
- **NDPR**: Sec. 2.8 (cookies), 3.1 (rights), 2.10 (breach)
- **UK PECR**: Reg. 6 (consent), Reg. 5 (security)
- **ISO 27001**: A.8.2 (information classification), A.9.4 (access control)

## 13. Contact

**Cookie Questions**: cookies@nairacloud.xyz
**DPO**: dpo@nairacloud.xyz
**Privacy**: privacy@nairacloud.xyz