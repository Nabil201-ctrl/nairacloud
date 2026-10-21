# WebSocket Deployment on NairaCloud

> **TL;DR** — Run your WebSocket server on a port inside the instance, set that port
> as the website origin, and connect with `wss://` to the platform HTTPS URL. No
> Caddy, certbot, or published 80/443 is required.

---

## How it works

The node edge terminates TLS and proxies WebSocket upgrades, so clients use WSS on
the same HTTPS hostname as any other site. The edge forwards the `Host`, `Origin`,
and upgrade headers to your origin port.

```
wss://web-<hostname>.nairacloud.xyz/ws
  │
  ▼
Node edge (:443, TLS + WebSocket proxy)
  │
  ▼
Instance origin (:8080) → your WebSocket server
```

---

## Prerequisites

- An instance with the `docker` capability profile (or `minimal` for a static binary).
- A WebSocket server image or binary.
- Optional: a custom domain whose A record points at the node IP.

No domain is needed for the platform URL.

---

## Step 1 — Provision an Instance

```bash
curl -X POST https://api.nairacloud.xyz/v1/instances \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer nc_live_..." \
  -d '{
    "planId": "plan_starter",
    "hostname": "ws-server",
    "image": "ubuntu-24.04",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll until `instanceStatus` is `RUNNING`, then SSH in:

```bash
ssh -p <sshPort> root@<node-ip>
```

---

## Step 2 — Deploy the WebSocket Server

```yaml
services:
  ws:
    image: ghcr.io/yourorg/ws-server:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      REDIS_URL: redis://redis:6379
      NODE_ENV: production
  redis:
    image: redis:7-alpine
    restart: unless-stopped
    volumes:
      - redis_data:/data

volumes:
  redis_data:
```

```bash
docker compose up -d
```

The server must bind `0.0.0.0`, not `127.0.0.1`.

---

## Step 3 — Set the Origin Port

In the dashboard:

1. Open the instance → **Networking**.
2. In **Networking → Sites**, set the `web` origin to `8080`.
3. Save.
4. Copy the **HTTPS URL** and use the WebSocket path, for example
   `wss://web-<hostname>.nairacloud.xyz/ws`.

Or via the API:

```bash
curl -X PATCH "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/web-origin" \
  -H "Authorization: Bearer nc_live_..." \
  -H "Content-Type: application/json" \
  -d '{"originPort":8080}'
```

---

## Step 4 — Verify

From inside the instance:

```bash
curl -s http://127.0.0.1:8080/health
```

From your laptop:

```bash
websocat wss://web-<hostname>.nairacloud.xyz/ws
# or, for a quick HTTP upgrade check:
curl -s -i -N \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: $(openssl rand -base64 16)" \
  -H "Sec-WebSocket-Version: 13" \
  https://web-<hostname>.nairacloud.xyz/ws
```

---

## Step 5 — Optional: Custom Domain

1. Add an **A record** for `ws.example.com` pointing at the node IP.
2. Keep it **DNS-only** if your provider proxies traffic.
3. Attach `ws.example.com` under **Custom domain**.
4. Connect to `wss://ws.example.com/ws`.

The same origin port serves every hostname on the instance.

---

## Common configurations

### WebSocket and HTTP on the same server

Run one process on the origin port and route inside it. The edge does not require a
separate WebSocket hostname.

### Several WebSocket containers behind one origin

Run a small Caddy/nginx proxy on port `8080` inside the instance and route by path:

```text
:8080 {
    handle /ws/* {
        reverse_proxy ws:8080
    }
    handle {
        reverse_proxy frontend:3000
    }
}
```

### Sticky sessions

If you run multiple WebSocket backends, use a load balancer inside the instance with
sticky sessions. The platform edge routes each connection to the instance; it does
not load-balance between nodes.

---

## Troubleshooting

| Problem | Check |
| --- | --- |
| **502 on the upgrade** | The origin port is wrong or the server is not listening on `0.0.0.0`. |
| **404 no site on this host** | Use the exact HTTPS URL, not the bare node IP. |
| **Connection resets immediately** | Check server logs. A proxy inside the instance must forward the `Upgrade`/`Connection` headers. |
| **CORS / origin rejected** | Validate the `Origin` header against your allowed frontend origins. |
| **TLS not ready** | Wait a few seconds on the platform URL. For a custom domain, check DNS and use DNS-only mode. |
| **Works locally, fails publicly** | Confirm the origin port matches and the server is bound to all interfaces. |

---

## Security notes

- Validate the `Origin` header to prevent cross-site WebSocket hijacking.
- Use `wss://` in production; the platform URL is already TLS.
- Authenticate the WebSocket handshake with a token or cookie.
- Monitor connection counts and per-IP limits in your server.
- Do not publish 80/443 from the instance; the edge owns them.
