# Deploying a Web App on NairaCloud

> **TL;DR** — Provision an instance (~30 s), SSH in, deploy a compose stack with a reverse proxy + frontend + backend (~5 min), point your domain at the host IP. Total first-time deploy: **~35 minutes** (including DNS propagation).

---

## Prerequisites

| What                          | How to get it                                                        |
| ----------------------------- | -------------------------------------------------------------------- |
| NairaCloud account            | Sign up at `https://api.nairacloud.com` (or your platform endpoint). |
| SSH key pair                  | `ssh-keygen -t ed25519` → upload the public key in the dashboard.    |
| Domain name                   | Register via Namecheap, Cloudflare, etc.                             |
| Docker Hub / GitHub account   | To push your app image (or use a public image).                      |

You also need a plan that publishes port **80** and/or **443**. Check the plan's `portMappings` in the dashboard — if it shows `{containerPort: 80}` and `{containerPort: 443}`, you're good. Otherwise, use a `full`/`docker` capSet plan and publish ports manually (see [Manual Port Publish](#manual-port-publish) below).

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard (GUI)

1. Go to **Instances → Create**.
2. Choose a plan (recommended: **Docker** / `capSet: docker` for DinD support).
3. Set hostname, e.g. `my-webapp`.
4. Select your uploaded SSH key.
5. Click **Create**.

### Via API

```bash
curl -X POST https://api.nairacloud.com/v1/instances \
  -H "Content-Type: application/json" \
  -b "access-cookie=..." \
  -d '{
    "planId": "plan_docker_2gb",
    "hostname": "my-webapp",
    "image": "ubuntu-24.04",
    "imageType": "os",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll until `status` becomes `RUNNING`:

```bash
while :; do
  status=$(curl -sb "access-cookie=..." \
    https://api.nairacloud.com/v1/instances/<instance-id>/payment-status 2>/dev/null \
    | jq -r '.instanceStatus')
  echo "$status"; [ "$status" = "RUNNING" ] && break || sleep 5
done
```

**Response fields you need:**

| Field        | Description                                           |
| ------------ | ----------------------------------------------------- |
| `ip`         | Host node public IP (e.g., `62.171.155.107`).         |
| `sshPort`    | Published SSH port on the host (e.g., `22003`).       |
| `portMappings` | Array of `{hostPort, containerPort}` for extra ports. |

---

## Step 2 — SSH Into Your Instance

```bash
ssh -p <sshPort> root@<ip>
# Example:
ssh -p 22003 root@62.171.155.107
```

The instance boots with Docker-in-Docker (DinD) already running. Verify:

```bash
docker info     # should show server version
docker ps       # should be empty
```

---

## Step 3 — Deploy Your Stack with Docker Compose

### Project layout

```
/root/webapp/
  ├── docker-compose.yml
  └── .env
```

### docker-compose.yml (recommended layout)

```yaml
version: "3.9"

services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - 80:80
      - 443:443
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data
      - caddy_config:/config
    depends_on:
      - frontend
      - backend
    networks:
      - web

  frontend:
    image: ghcr.io/yourorg/your-frontend:latest
    restart: unless-stopped
    networks:
      - web

  backend:
    image: ghcr.io/yourorg/your-backend:latest
    environment:
      - DATABASE_URL=postgresql://user:pass@db:5432/app
      - NEXT_PUBLIC_API_URL=http://backend:3000
    networks:
      - web

  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: app
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
    volumes:
      - pg_data:/var/lib/postgresql/data
    networks:
      - web

volumes:
  caddy_data:
  caddy_config:
  pg_data:

networks:
  web:
```

### Caddyfile

```
your-domain.com {
    encode gzip
    reverse_proxy frontend:3000
    @api {
        reverse_proxy backend:3000
    }
}
```

### Launch

```bash
cd /root/webapp
docker compose up -d --build
```

---

## Step 4 — Map Your Domain

### Point DNS at the host IP

In your DNS provider, create an **A record**:

| Record | Name            | Value       |
| ------ | --------------- | ----------- |
| A      | `@`             | `<ip>`      |
| A      | `www`           | `<ip>`      |

This is the **host node IP** (the `ip` field from the instance response), **not** the container's internal `172.17.x.x` address.

### Host-level DNAT (if your plan did not pre-publish 80/443)

If your plan's `portMappings` did not include ports 80 and 443, you need to ask the control plane to add them. From the dashboard:

**Instances → <your instance> → ... → Rebuild → Advanced → Add Port Mapping**

or via API:

```bash
curl -X POST https://api.nairacloud.com/v1/instances/<id>/action \
  -b "access-cookie=..." \
  -d '{"action":"REBUILD","image":"ubuntu-24.04"}'
```

Then re-run `docker compose up -d` inside the instance.

---

## Step 5 — Verify

```bash
# Inside the instance
curl -s http://127.0.0.1:3000/health   # frontend
curl -s http://127.0.0.1:3000/api/health # backend

# From your laptop (after DNS propagates)
curl -s https://your-domain.com/health
```

Caddy auto-provisions TLS via Let's Encrypt (ACME HTTP-01). Check its logs:

```bash
docker logs <caddy-container>
```

---

## Timing Summary

| Step                  | Duration                    |
| --------------------- | --------------------------- |
| Instance provisioning | ~30 seconds                 |
| SSH + DinD check      | ~5 seconds                  |
| Pull images + start   | ~1–5 minutes (first deploy)   |
| DNS propagation       | ~5 – 45 minutes (TTL-based) |
| TLS via ACME          | ~10 seconds (after DNS)     |
| **Total (first deploy)| **~35 minutes**             |

Subsequent deploys (image updates only): **~1 minute** (pull + restart).

---

## What If My Plan Doesn't Have Port Mappings?

You have two options:

### Option A — Use a plan with service ports

Ask an admin to update your plan to include `portMappings`:

```json
{
  "portMappings": [
    {"hostPort": 0, "containerPort": 80},
    {"hostPort": 0, "containerPort": 443}
  ]
}
```

When `hostPort` is `0`, the agent auto-allocates a stable host port and persists it.

### Option B — Manual port publish (services-only plan)

If your plan is `capSet: docker` or `capSet: full`, you can add ports via the **rebuild** API:

```bash
curl -X POST "https://api.nairacloud.com/v1/instances/<id>/action" \
  -b "access-cookie=..." \
  -d '{"action":"REBUILD","portMappings":[
    {"hostPort":0,"containerPort":80},
    {"hostPort":0,"containerPort":443},
    {"hostPort":0,"containerPort":22}
  ]}'
```

The returned `portMappings` in the instance object give you the actual host ports to use for DNS/DNAT.

---

## Monitoring & Maintenance

| Task                      | Command                                                    |
| ------------------------- | ---------------------------------------------------------- |
| View service logs         | `docker compose logs -f`                                   |
| Restart all services      | `docker compose restart`                                   |
| Update to latest images   | `docker compose pull && docker compose up -d`              |
| Rebuild instance image    | Dashboard → Rebuild → select new OS image                    |
| Check instance health     | `docker ps` / dashboard health indicator                     |
| View resource usage       | Dashboard → Metrics tab or SSH `df -h /var/lib/docker`     |

---

## Troubleshooting

### "Connection refused" on port 80/443

1. Confirm `docker compose ps` shows Caddy running.
2. Check `docker logs <caddy>` for ACME errors.
3. Verify DNS A record resolves to the host IP (`dig +short your-domain.com`).
4. Check host-level iptables DNAT rules: `iptables -t nat -L -n` on the node.

### "Permission denied" on Docker commands

Your instance must use a `docker` or `full` capSet plan. Re-provision with a plan that supports Docker-in-Docker, or contact support.

### TLS stuck in staging

Caddy uses Let's Encrypt by default. If DNS is not yet propagated, ACME will fail. Wait for TTL expiry, then `docker compose restart caddy`.

---

## Security Notes

- SMTP (port 25) egress is **blocked** on all instances per the Acceptable Use Policy.
- Cloud metadata endpoint (`169.254.169.254`) is blocked.
- The container root filesystem is **read-only**; persisted state must live in named volumes or the `/var/lib/docker` disk image.
- Egress to the control plane IP is restricted via iptables.
