# Deploying a Backend Service on NairaCloud

> **TL;DR** — Provision an instance (~30 s), SSH in, deploy your background/long-running service (~2 min). Total: **~5 minutes**.

---

## Overview

A **backend service** is a non-HTTP, long-running process (worker, queue consumer, cron, scheduled job, or a service that communicates via internal Docker networking only). It does not need to listen on any published port. The simplest plan is `os` (SSH-only, no service ports).

This guide covers:
- Provisioning an SSH-only instance
- Deploying your backend service container
- Running cron jobs or scheduled tasks
- Monitoring and maintenance

---

## Prerequisites

| What         | How to get it                                                          |
| ------------ | ---------------------------------------------------------------------- |
| NairaCloud account | Sign up at `https://api.nairacloud.com`.                           |
| SSH key      | `ssh-keygen -t ed25519` → upload public key in the dashboard.          |
| Service image| Pushed to Docker Hub, GitHub Container Registry, or another registry.  |

For a backend service with no public-facing port, a basic OS plan (`capSet: docker` is sufficient) works. You do not need service port mappings.

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard

1. Go to **Instances → Create**.
2. Choose an OS plan (e.g., Ubuntu 24.04, 2 vCPU, 4 GB RAM).
3. Set hostname, e.g. `my-backend-worker`.
4. Select your SSH key.
5. Click **Create**.

### Via API

```bash
curl -X POST https://api.nairacloud.com/v1/instances \
  -H "Content-Type: application/json" \
  -b "access-cookie=..." \
  -d '{
    "planId": "plan_basic_2gb",
    "hostname": "my-backend-worker",
    "image": "ubuntu-24.04",
    "imageType": "os",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll for readiness:

```bash
INSTANCE_ID="<instance-id>"
while :; do
  status=$(curl -sb "access-cookie=..." \
    "https://api.nairacloud.com/v1/instances/$INSTANCE_ID/payment-status" \
    | jq -r '.instanceStatus')
  echo "$status"; [ "$status" = "RUNNING" ] && break || sleep 5
done
```

---

## Step 2 — SSH Into Your Instance

```bash
# Get the instance SSH port and IP
ssh -p <sshPort> root@<ip>
# Example:
ssh -p 22045 root@62.171.155.107
```

Verify Docker is running:

```bash
docker info
```

---

## Step 3 — Deploy Your Backend Service

### Option A — Long-running background service

```bash
docker run -d \
  --name worker \
  --restart unless-stopped \
  -e REDIS_URL=redis://redis:6379 \
  -e DATABASE_URL=postgresql://user:pass@db:5432/app \
  ghcr.io/yourorg/your-worker:latest
```

If your worker depends on Redis or Postgres, start them as additional containers:

```bash
docker run -d --name redis --restart unless-stopped redis:7-alpine
docker run -d --name db \
  --restart unless-stopped \
  -e POSTGRES_DB=app \
  -e POSTGRES_USER=user \
  -e POSTGRES_PASSWORD=pass \
  -v worker_pg:/var/lib/postgresql/data \
  postgres:16-alpine
```

### Option B — Docker Compose (recommended for multi-container)

```yaml
# /root/backend/docker-compose.yml
version: "3.9"

services:
  worker:
    image: ghcr.io/yourorg/your-worker:latest
    restart: unless-stopped
    depends_on:
      - redis
      - db
    environment:
      REDIS_URL: redis://redis:6379
      DATABASE_URL: postgresql://user:pass@db:5432/app
    networks:
      - backend

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    networks:
      - backend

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
      - backend

volumes:
  pg_data:

networks:
  backend:
```

```bash
cd /root/backend
docker compose up -d
```

---

## Running Scheduled Tasks (Cron)

Use the instance's local cron. First, ensure cron is running:

```bash
# Ubuntu/Debian
service cron start   # or: cron

# Or use a cron container
docker run -d --name cron --restart unless-stopped \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v $(pwd)/crontab:/etc/cron.d/jobs \
  alpine:latest sh -c "apk add --no-cache dcron && dcron -f"
```

### Crontab example

```bash
# Edit crontab
crontab -e

# Run cleanup every hour
0 * * * * docker exec your-worker python manage.py cleanup

# Run reports every day at midnight
0 0 * * * docker exec your-worker python manage.py send-reports
```

---

## Running One-Off Jobs

Use `docker exec` to run a one-off command inside your running service:

```bash
# Run a migration
docker exec -it worker python manage.py migrate

# Run a shell inside the container
docker exec -it worker sh
```

Or use `docker run` with `--rm` for a throwaway container:

```bash
docker run --rm \
  --network backend_backend \
  -e DATABASE_URL=postgresql://user:pass@db:5432/app \
  ghcr.io/yourorg/your-worker:latest \
  python manage.py migrate
```

---

## Monitoring

### View logs

```bash
# Single container
docker logs -f worker

# Full compose stack
docker compose logs -f

# Last 100 lines of all services
docker compose logs --tail=100
```

### View resource usage

```bash
# Live resource usage (CPU, memory, disk, network)
docker stats

# Or from the control plane dashboard:
curl -sb "access-cookie=..." \
  "https://api.nairacloud.com/v1/instances/<id>/metrics?range=1h"
```

### Health and status

```bash
# Instance health (includes nested DinD service listing)
curl -sb "access-cookie=..." \
  "https://api.nairacloud.com/v1/instances/<id>/health"

# Or inside the instance:
docker ps              # list running containers
```

### Disk usage

```bash
# Check isolated disk usage (your instance's disk image)
df -h /var/lib/docker
```

---

## Timing Summary

| Step              | Duration               |
| ----------------- | --------------------- |
| Provision instance | ~30 seconds           |
| SSH in            | ~5 seconds            |
| Deploy containers  | ~30 seconds – 2 minutes|
| Verify running     | ~5 seconds            |
| **Total**         | **~3–5 minutes**      |

Subsequent service updates (image pull + restart): **~30 seconds**.

---

## Updating Your Service

```bash
# Pull and redeploy
docker compose pull
docker compose up -d

# Or with zero downtime (if your service supports graceful shutdown)
docker compose up -d --scale worker=2
docker compose up -d --scale worker=1
```

### Rebuild the instance (new OS image or port changes)

```bash
curl -X POST "https://api.nairacloud.com/v1/instances/<id>/action" \
  -b "access-cookie=..." \
  -d '{"action":"REBUILD","image":"ubuntu-24.04"}'
```

Your Docker containers are stored on the isolated disk image and **persist** across rebuilds. Only OS-level changes are lost.

---

## Troubleshooting

| Problem                  | Solution                                                       |
| ------------------------ | ------------------------------------------------------------- |
| Worker container exits   | `docker logs <container>` — check env vars, DB connectivity.  |
| Redis/Postgres unreachable | Confirm `--network backend` and service names match compose.  |
| Cron jobs don't fire     | Ensure cron daemon is running; check `service cron status`.   |
| "Permission denied"     | Plan must be `capSet: docker` or `full`; re-provision if needed. |
| Disk full                | `df -h /var/lib/docker` — upgrade plan storage if needed.      |

---

## Security Notes

- **No public ports**: backend services are not reachable from the internet by default — only via SSH or Docker networking.
- **Egress enforcement**: SMTP (port 25) and cloud metadata (`169.254.169.254`) are blocked at the host iptables level.
- **Read-only root FS**: the container OS is read-only; persist state in named volumes (`docker volume`).
- **Secrets**: store credentials in `/run/nairacloud/credentials.conf` (mounted read-only) or environment files (`.env`).
- **Cron isolation**: prefer running scheduled jobs inside Docker containers rather than the host, to keep state isolated.
