# Deploying an API Service on NairaCloud

> **TL;DR** — Provision an instance (~30 s), SSH in, run your HTTP API on a port
> inside the instance (~2 min), set that port on a **site** (default `web`, or add
> label `api`), and call the public HTTPS URL. Total: **~5 minutes**. No Caddy, DNS,
> or published port is needed for the platform URL.

---

## Overview

An **API service** is an HTTP/REST process exposed on one port. The node edge
terminates TLS and forwards requests to that origin port, so many APIs can share one
node without competing for ports 80/443.

Use this guide for HTTP APIs. For raw TCP, gRPC without an HTTP gateway, databases,
or game servers, use **Publish a TCP port** instead (see the end of this guide).

---

## Prerequisites

| What | How to get it |
| --- | --- |
| NairaCloud account | Sign up at `https://www.nairacloud.xyz`. |
| SSH key | `ssh-keygen -t ed25519`, then upload the public key. |
| API image | Pushed to a registry (Docker Hub, GHCR, etc.). |
| Capability profile | `docker` for containers, or `minimal` for a static binary. |

---

## Step 1 — Provision an Instance

### Via dashboard

1. Go to **Instances → Create**.
2. Pick a plan with the `docker` capability profile if you are using a container.
3. Set a hostname, for example `my-api`.
4. Select your SSH key and create the instance.

### Via API

```bash
curl -X POST https://api.nairacloud.xyz/v1/instances \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer nc_live_..." \
  -d '{
    "planId": "plan_starter",
    "hostname": "my-api",
    "image": "ubuntu-24.04",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll for readiness:

```bash
INSTANCE_ID="<instance-id>"
while :; do
  status=$(curl -s -H "Authorization: Bearer nc_live_..." \
    "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/payment-status" \
    | jq -r '.instanceStatus')
  echo "$status"; [ "$status" = "RUNNING" ] && break || sleep 5
done
```

---

## Step 2 — SSH Into the Instance

```bash
ssh -p <sshPort> root@<node-ip>
```

---

## Step 3 — Deploy the API Container

```bash
docker run -d \
  --name my-api \
  --restart unless-stopped \
  -p 8080:8080 \
  -e DATABASE_URL=postgresql://user:pass@db:5432/app \
  -e NODE_ENV=production \
  ghcr.io/yourorg/your-api:latest
```

Or with Compose:

```yaml
services:
  api:
    image: ghcr.io/yourorg/your-api:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      DATABASE_URL: postgresql://user:pass@db:5432/app
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    volumes:
      - pg_data:/var/lib/postgresql/data
    environment:
      POSTGRES_DB: app
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass

volumes:
  pg_data:
```

The `ports` mapping here is **inside the instance**. It is not a public host port;
the platform edge reaches it through the instance's container IP. Do not publish
`80`/`443`.

Test locally inside the instance:

```bash
curl -s http://127.0.0.1:8080/health
```

The API must bind `0.0.0.0`, not `127.0.0.1`.

---

## Step 4 — Set the Origin Port and Call the API

In the dashboard:

1. Open the instance → **Networking → Sites**.
2. Set the `web` origin to `8080`, or **Add a site** labeled `api` on `8080`.
3. Save.
4. Use the **HTTPS URL** on that site card.

Or via the API:

```bash
curl -X PATCH "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/web-origin" \
  -H "Authorization: Bearer nc_live_..." \
  -H "Content-Type: application/json" \
  -d '{"originPort":8080}'

# Dedicated API Host on the same instance:
# POST /v1/instances/$INSTANCE_ID/routes  {"label":"api","originPort":8080}
# → https://api-<hostname>.nairacloud.xyz
```

Verify from anywhere:

```bash
curl -s https://<hostname>.nairacloud.xyz/health
```

The edge sets `X-Forwarded-For`, `X-Forwarded-Host`, and `X-Forwarded-Proto`.
Enable your framework's trust-proxy setting if it generates absolute URLs or reads
client IPs.

---

## Step 5 — Optional: Custom Domain

1. Add an **A record** for the API hostname pointing at the node's public IPv4.
2. Keep the record **DNS-only** if your provider offers a proxy.
3. Attach the hostname under **Custom domain** in Networking.
4. The platform issues TLS automatically.

```
https://api.example.com → node edge (:443) → instance origin (:8080)
```

---

## Raw TCP, gRPC, and non-HTTP services

The website edge speaks HTTP. For a database, game server, MQTT broker, or raw
gRPC without an HTTP gateway, publish a TCP port instead:

1. Start the service on a container port, for example `5432`.
2. In **Networking**, use **Publish a TCP port** with `5432`.
3. Connect to `tcp://<node-ip>:<hostPort>`.

Published ports start at `23000` and are separate from the website edge.

---

## Routing summary

| Traffic | Address | Notes |
| --- | --- | --- |
| HTTP site | `https://{hostname}.nairacloud.xyz` for `web`; `https://{label}-{hostname}.nairacloud.xyz` for other labels | Up to 10 sites per instance. |
| sslip alias | `https://<node-ip>.{hostname}.sslip.io` for `web`; `https://<node-ip>.{label}-{hostname}.sslip.io` otherwise | IP-first; useful if the NairaCloud address is not resolving. |
| Custom domain | `https://api.example.com` | A record + attach to a site (`routeLabel`). |
| Raw TCP | `tcp://<node-ip>:<hostPort>` | Publish a TCP port. |
| SSH | `ssh -p <sshPort> root@<node-ip>` | Unique port per instance. |

Unknown Hosts and the bare node IP return 404; always use an explicit site Host
or a custom domain.

---

## Capability profile

| CapSet | Use case |
| --- | --- |
| `minimal` | Static binary, no Docker. |
| `docker` | **Recommended** — containers and Compose. |
| `full` | Dedicated plans only (KVM, GPU, privileged). |

---

## Monitoring & maintenance

| Task | Command |
| --- | --- |
| View logs | `docker logs -f my-api` |
| Restart | `docker restart my-api` |
| Update image | `docker pull ... && docker compose up -d` |
| Check health | `docker ps` / dashboard health indicator |
| Resource usage | Dashboard → Metrics or `df -h /var/lib/docker` |

---

## Troubleshooting

### `502 Bad Gateway`

1. Confirm the container is running.
2. Confirm the app listens on the origin port: `curl http://127.0.0.1:8080`.
3. Confirm it binds `0.0.0.0`.
4. Re-save the origin port if you changed it.

### `404 no site on this host`

Use the exact HTTPS URL from the dashboard. The bare node IP is not a site address
when the node hosts more than one instance.

### Connection refused on a published port

1. Confirm `docker ps` shows the container.
2. Check the **Published ports** table for the actual host port.
3. Check host DNAT: `iptables -t nat -L -n | grep <hostPort>` on the node.

### Permission denied on Docker

Use a plan with the `docker` or `full` capability profile.

---

## Payment verification

```bash
curl -s -H "Authorization: Bearer nc_live_..." \
  https://api.nairacloud.xyz/v1/instances/<id>/payment-status
```
