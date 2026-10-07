# Deploying an API Service on NairaCloud

> **TL;DR** — Provision an instance with an exposed port (~30 s), SSH in, run your API container on the published port (~2 min). Total: **~5 minutes** for a basic deploy.

---

## Overview

An **API service** is a single HTTP/REST/gRPC process exposed on one (or more) published port(s). Unlike a full web app, there is no separate frontend or reverse proxy at the instance level — the API listens directly on its published port.

This guide covers:
- Provisioning an instance with a pre-exposed port
- Deploying your API container
- Verifying and updating

---

## Prerequisites

| What         | How to get it                                                          |
| ------------ | ---------------------------------------------------------------------- |
| NairaCloud account | Sign up at `https://api.nairacloud.com`.                           |
| SSH key      | `ssh-keygen -t ed25519` → upload public key in the dashboard.          |
| API image    | Pushed to Docker Hub, GitHub Container Registry, or another registry.|

You need a plan that includes the port(s) your API will use in `portMappings`. For example, if your API listens on port `8080`, your plan should have:

```json
{
  "portMappings": [
    {"hostPort": 0, "containerPort": 8080}
  ]
}
```

If you don't have a plan with the right port mapping, use `full` or `docker` capSet and add the port via [Manual Port Publish](#manual-port-publish) below.

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard

1. Go to **Instances → Create**.
2. Choose a plan with `portMappings` for your API port (e.g., 80, 443, 8080).
3. Set hostname, e.g. `my-api`.
4. Select your SSH key.
5. Click **Create**.

### Via API

```bash
curl -X POST https://api.nairacloud.com/v1/instances \
  -H "Content-Type: application/json" \
  -b "access-cookie=..." \
  -d '{
    "planId": "plan_api_1gb",
    "hostname": "my-api",
    "image": "ubuntu-24.04",
    "imageType": "os",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Wait for `status` to become `RUNNING`:

```bash
INSTANCE_ID="<instance-id>"
while :; do
  status=$(curl -sb "access-cookie=..." \
    "https://api.nairacloud.com/v1/instances/$INSTANCE_ID/payment-status" \
    | jq -r '.instanceStatus')
  echo "$status"; [ "$status" = "RUNNING" ] && break || sleep 5
done
```

### Note the published ports

```bash
curl -sb "access-cookie=..." \
  "https://api.nairacloud.com/v1/instances/$INSTANCE_ID" \
  | jq '.portMappings'
```

You'll get something like:

```json
[
  {"hostPort": 22054, "containerPort": 22},
  {"hostPort": 30081, "containerPort": 8080}
]
```

- **SSH port**: `22054` (always the first entry with `containerPort: 22`)
- **API port**: `30081` (your API on the host)

---

## Step 2 — SSH Into Your Instance

```bash
ssh -p 22054 root@62.171.155.107
```

> The IP and SSH port come from the instance object (`ip` and `portMappings[0].hostPort`).

Verify Docker is running:

```bash
docker info
```

---

## Step 3 — Deploy Your API

### Option A — Single container (simplest)

```bash
docker run -d \
  --name my-api \
  --restart unless-stopped \
  -p 8080:8080 \
  -e DATABASE_URL=postgresql://user:pass@db:5432/app \
  -e NODE_ENV=production \
  ghcr.io/yourorg/your-api:latest
```

The `-p 8080:8080` maps the container port 8080 to the host port 8080 **inside the instance**. Since your plan already published a host port (e.g. `30081`) to this container port, traffic reaching `30081` on the node IP will forward to your container.

### Option B — Docker Compose (for multi-service APIs)

```yaml
# /root/my-api/docker-compose.yml
version: "3.9"
services:
  api:
    image: ghcr.io/yourorg/your-api:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      DATABASE_URL: "postgresql://user:pass@db:5432/app"
      NODE_ENV: production
    networks:
      - api

  db:
    image: postgres:16-alpine
    restart: unless-stopped
    volumes:
      - pg_data:/var/lib/postgresql/data
    environment:
      POSTGRES_DB: app
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
    networks:
      - api

volumes:
  pg_data:

networks:
  api:
```

```bash
cd /root/my-api
docker compose up -d
```

---

## Step 4 — Verify Your API

```bash
# Inside the instance:
curl -s http://127.0.0.1:8080/health

# From your laptop (using the host-assigned port):
curl -s http://<host-ip>:30081/health
# Example:
curl -s http://62.171.155.107:30081/health
```

Check container logs:

```bash
docker ps              # see container names
docker logs my-api     # or: docker compose logs -f api
```

---

## Step 5 — Add a Domain (Optional)

If you want to expose your API on a clean subdomain (e.g. `api.example.com`), the simplest approach is to use the **host-level Caddy/Nginx** on the node, or run a lightweight reverse proxy inside your instance.

### Inside-instance reverse proxy (recommended)

Add a Caddy container to your compose file on the published port:

```yaml
version: "3.9"
services:
  caddy:
    image: caddy:2
    ports:
      - 80:80    # use 443:443 if you prefer TLS
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data
    depends_on:
      - api

  api:
    image: ghcr.io/yourorg/your-api:latest
    ports:
      - 8080:8080

volumes:
  caddy_data:
```

**Caddyfile:**

```
api.example.com {
    reverse_proxy api:8080
}
```

Then point `api.example.com` DNS A record at the **host node IP**.

---

## Updating Your API

### Rebuild and redeploy

```bash
# Push a new image
docker build -t ghcr.io/yourorg/your-api:v2 .
docker push ghcr.io/yourorg/your-api:v2

# On the instance, pull and restart
docker pull ghcr.io/yourorg/your-api:v2
docker compose up -d  # or: docker rm -f my-api && docker run ... -p 8080:8080 ghcr.io/yourorg/your-api:v2
```

### Zero-downtime with Docker Compose

```bash
docker compose pull api
docker compose up -d --scale api=2  # temporarily run both
docker compose up -d --scale api=1  # old container stops
```

---

## Manual Port Publish

If your plan did not pre-publish the port your API needs, add it via the rebuild endpoint:

```bash
curl -X POST "https://api.nairacloud.com/v1/instances/<id>/action" \
  -b "access-cookie=..." \
  -d '{"action":"REBUILD","portMappings":[
    {"hostPort":0,"containerPort":22},
    {"hostPort":0,"containerPort":8080}
  ]}'
```

After the rebuild completes, inspect the instance to get the allocated host port:

```bash
curl -sb "access-cookie=..." \
  "https://api.nairacloud.com/v1/instances/<id>" \
  | jq '.portMappings'
```

The new host port is stable — it persists across future rebuilds of the same instance.

---

## Timing Summary

| Step              | Duration               |
| ----------------- | --------------------- |
| Provision instance | ~30 seconds           |
| SSH in            | ~5 seconds            |
| Deploy container  | ~30 seconds – 2 minutes|
| DNS + verify      | ~5 minutes (optional)  |
| **Total**         | **~5 minutes**         |

---

## API Reference

| Method | Endpoint                                       | Description                            |
| ------ | ----------------------------------------------- | -------------------------------------- |
| POST   | `/v1/instances`                                 | Create instance (uses plan port mappings) |
| GET    | `/v1/instances/:id`                             | Get instance details (including ports) |
| GET    | `/v1/instances/:id/payment-status`              | Poll provisioning status               |
| POST   | `/v1/instances/:id/action`                      | Start/Stop/Reboot/Rebuild              |
| POST   | `/v1/instances/:id/rebuild`                     | Rebuild with new image or ports        |
| POST   | `/v1/instances/:id/verify-payment`              | Manual payment retry (if stuck)        |
| GET    | `/v1/instances/:id/health`                      | Live health check                      |

---

## Troubleshooting

| Problem                         | Solution                                                    |
| ------------------------------- | ----------------------------------------------------------- |
| API not reachable on host port  | Check `portMappings` in instance object; confirm plan exposes the right containerPort. |
| "Connection refused" on `:8080` | Container not running — `docker ps` and restart.            |
| "Permission denied" on `docker` | Plan must be `capSet: docker` or `full`; re-provision.      |
| Egress errors from API          | SMTP (port 25) and cloud metadata (`169.254.169.254`) are blocked by policy. |

---

## Security Notes

- All containers run with **egress enforcement**: port 25 (SMTP), cloud metadata, and cross-container hairpin traffic are blocked.
- The root filesystem is **read-only** — write to named volumes or bind mounts.
- SSH access is only via the key you uploaded; root password login is opt-in.
