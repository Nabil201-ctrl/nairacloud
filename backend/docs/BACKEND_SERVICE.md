# Deploying a Backend Service on NairaCloud

> **TL;DR** — Provision an instance (~30 s), SSH in, deploy your background/long-running service (~2 min). Total: **~5 minutes**.

---

## Overview

A **backend service** is a non-HTTP, long-running process (worker, queue consumer, cron, scheduled job, or a service that communicates via internal Docker networking only). It does not need to listen on any published port. The simplest plan is `capSet: minimal` (SSH-only, no service ports, maximum isolation).

This guide covers:
- Provisioning an SSH-only instance
- Deploying your backend service container
- Running cron jobs or scheduled tasks
- Monitoring and maintenance

---

## Prerequisites

| What         | How to get it                                                          |
| ------------ | ---------------------------------------------------------------------- |
| NairaCloud account | Sign up at `https://www.nairacloud.xyz`.                           |
| SSH key      | `ssh-keygen -t ed25519` → upload public key in the dashboard.          |
| Service image| Pushed to Docker Hub, GitHub Container Registry, or another registry.  |

**For a backend service with no public-facing port, a basic `minimal` or `docker` capSet plan works.**

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard

1. Go to **Instances → Create**.
2. Choose an OS plan (e.g., Ubuntu 24.04, 2 vCPU, 4 GB RAM). Select `capSet: minimal` for maximum isolation.
3. Set hostname, e.g. `my-backend-worker`.
4. Select your SSH key.
5. Click **Create**.

### Via API

```bash
curl -X POST https://api.nairacloud.xyz/v1/instances \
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
    "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/payment-status" \
    | jq -r '.instanceStatus')
  echo "$status"; [ "$status" = "RUNNING" ] && break || sleep 5
done
```

---

## Step 2 — SSH Into Your Instance

```bash
ssh -p <sshPort> root@<ip>
# Example: ssh -p 22045 root@62.171.155.107
```

Verify Docker is running:

```bash
docker info
```

---

## Step 3 — Deploy Your Backend Service

### Simple worker (single container)

```bash
docker pull ghcr.io/yourorg/your-worker:latest

docker run -d \
  --name worker \
  --restart unless-stopped \
  -e REDIS_URL=redis://host.docker.internal:6379 \
  -e DATABASE_URL=postgresql://user:pass@host.docker.internal:5432/db \
  ghcr.io/yourorg/your-worker:latest
```

### With Docker Compose (requires `capSet: docker`)

```yaml
# docker-compose.yml
version: "3.9"

services:
  worker:
    image: ghcr.io/yourorg/your-worker:latest
    restart: unless-stopped
    environment:
      - REDIS_URL=redis://redis:6379
      - DATABASE_URL=postgresql://user:pass@db:5432/app
    depends_on:
      - redis
      - db

  redis:
    image: redis:7-alpine
    restart: unless-stopped

  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_DB: app
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
    volumes:
      - pg_data:/var/lib/postgresql/data

volumes:
  pg_data:
```

```bash
docker compose up -d
```

### Cron jobs inside the instance

```bash
# Edit crontab
crontab -e

# Example: run cleanup every hour
0 * * * * docker run --rm --network host ghcr.io/yourorg/cleanup:latest
```

---

## Step 4 — Monitoring & Maintenance

| Task                      | Command                                                    |
| ------------------------- | ---------------------------------------------------------- |
| View service logs         | `docker logs -f worker`                                    |
| Restart service           | `docker restart worker`                                    |
| Update image              | `docker pull ... && docker stop worker && docker rm worker && docker run ...` |
| Run cron manually         | `docker run --rm ...`                                      |
| Check health              | `docker ps` / dashboard health indicator                   |
| Resource usage            | Dashboard → Metrics or `df -h /var/lib/docker`             |

---

## Capability Profile Selection

| CapSet | When to Use |
|--------|-------------|
| `minimal` | **Recommended for workers** — read-only rootfs, max isolation, no DinD needed |
| `docker` | Need Docker Compose, Redis/Postgres sidecars, or DinD |
| `full` | Dedicated plans only — KVM, GPU, kernel modules |

---

## Security Notes

- **`minimal` capSet**: Read-only rootfs, AppArmor, no-new-privileges — best for untrusted workloads.
- **Persistent data** must go in named volumes or `/var/lib/docker` (the instance's dedicated disk image).
- **Egress restrictions**: SMTP (25), cloud metadata, control plane IP blocked.
- **No service ports needed** — workers communicate via internal Docker networking or external APIs.

---

## Payment Verification

```bash
# Check payment + provisioning status
curl -sb "access-cookie=..." \
  https://api.nairacloud.xyz/v1/instances/<id>/payment-status
```