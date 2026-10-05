# Logging in to NairaCloud

NairaCloud has two distinct "logins":

1. **Control plane** — authenticate to the API dashboard and CLI (`https://api.nairacloud.xyz`).
2. **Provisioned instance** — open a shell on a running compute instance (SSH or browser console).

---

## 1. Logging into the control plane

### Browser session (primary flow)

This is how users sign up, verify their email, and log in via cookies.

1. **Sign up**

   ```http
   POST https://api.nairacloud.xyz/v1/auth/signup
   Content-Type: application/json

   { "email": "you@example.com", "password": "…", "name": "Your name" }
   ```

2. **Verify email with the OTP** (6-digit code, valid 10 minutes)

   ```http
   POST https://api.nairacloud.xyz/v1/auth/verify-email
   Content-Type: application/json

   { "email": "you@example.com", "otp": "123456" }
   ```

3. **Log in**

   ```http
   POST https://api.nairacloud.xyz/v1/auth/login
   Content-Type: application/json

   { "email": "you@example.com", "password": "…" }
   ```

   Login sets three httpOnly cookies:

   | Cookie      | httpOnly | Purpose              |
   | ----------- | -------- | ---------------------- |
   | `nc_access` | yes      | JWT access token, 15 min |
   | `nc_refresh`| yes      | JWT refresh token, 7 days |
   | `nc_csrf`   | **no**   | Double-submit CSRF token |

   Include the CSRF header on every mutating request:

   ```http
   X-CSRF-Token: <value of nc_csrf cookie>
   ```

   Session expiry → automatic refresh: when a call returns `401` with `error.code = UNAUTHORIZED`, retry with a refresh call before failing:

   ```http
   POST https://api.nairacloud.xyz/v1/auth/refresh
   (body: none, cookies only)
   ```

   Log out: `POST /v1/auth/logout`.

   To inspect your session: `GET https://api.nairacloud.xyz/v1/auth/me` (and `GET /v1/users/me`), which returns `id, email, name, role, status, orgId, twoFactorEnabled`.

> ⚠️ Do **not** store the JWT in `localStorage`. The session lives in httpOnly cookies; keep requests `credentials: 'include'`.

### Programmatic / mobile auth (no browser)

Use an API key or a raw JWT Bearer token (CSRF is skipped):

```
Authorization: Bearer nc_live_<secret>
```

Create keys at `POST /v1/api-keys` — the raw secret is shown **once** at creation. A plain JWT Bearer token is also accepted as a fallback.

---

## 2. SSH login to a provisioned instance

After provisioning, each instance gets a public IP and exposes SSH as `root`:

```bash
ssh root@<instance-ip>
```

The key used is the SSH public key registered under **Dashboard → SSH keys** when the instance was created (the API stores it in `InstanceSpec.sshPublicKey` and passes it to the agent at `POST /agent/v1/instances`). If you have not yet added a key, add it in the dashboard before creating an instance — the dashboard also shows the assigned IP on the instance detail page.

The instance is a container managed by the Go node agent on NODE-01 / NODE-02, so there is no host to log into — the "cluster" is the set of provisioned instances.

---

## 3. Browser console session (WebSocket)

For a quick in-browser terminal without SSH, the dashboard opens a short-lived console session:

1. Open the instance detail page (`/dashboard/instances/<id>`), open the **Console** tab — it works only while the instance is `RUNNING`.
2. The client requests a one-time token:

   ```http
   GET https://api.nairacloud.xyz/v1/instances/<instance-id>/console-token
   Accept: application/json

   { "token": "…", "expiresIn": 60, "namespace": "/ws" }
   ```

3. Connect to the Socket.IO gateway and subscribe with the token:

   ```js
   import { io } from "socket.io-client";

   const socket = io("wss://api.nairacloud.xyz/socket.io/", {
     withCredentials: true,
     transports: ["websocket", "polling"],
   });

   socket.on("connect", () => {
     socket.emit("console.subscribe", { instanceId: "<instance-id>", token: "<token>" });
   });
   ```

   Gateway: `wss://api.nairacloud.xyz/socket.io/`, namespace `/ws`.

   On success the gateway emits `instance.provisioning.progress` with `{ instanceId, step: "console-attached" }`.

4. Forward typed input back to the gateway:

   ```js
   socket.emit("console.input", { instanceId: "<instance-id>", data: "…" });
   ```

   Output arrives as `console.data { instanceId, data }`.

### Security notes

- `console-token` is a random 24-char string stored in Redis with a **60-second TTL** (`CONSOLE_TOKEN_TTL_SECONDS`). The token binds `instanceId` + `userId`, and the console closes automatically on expiry. Refresh the tab to get a new token.
- On `console.subscribe`, the gateway rejects invalid tokens with `CONSOLE_TOKEN_INVALID` (message: "Console token expired"). Non-admin users may only join `console:<instanceId>` for their own instance; `ADMIN` may attach to any.
- If the WebSocket is unreachable the token remains valid for its full 60s, but no terminal I/O will flow.
