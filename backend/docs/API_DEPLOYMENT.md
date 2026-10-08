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

**Choose a plan with `capSet: docker` and the correct `portMappings` for your API port.**

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard

1. Go to **Instances → Create**.
2. Choose a plan with `portMappings` for your API port (e.g., 80, 443, 8080, 3000).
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

Wait for `status` to become `RUNNING` (use **payment-status** endpoint):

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
  | jq '.portMappings, .capSet, .networkMode'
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

**Routed plans (dedicated public IP):**
```bash
ssh root@<ip>
```

**Shared plans (host port):**
```bash
ssh -p <sshPort> root@<ip>
# Example: ssh -p 22054 root@62.171.155.107
```

---

## Step 3 — Deploy Your API Container

```bash
# Pull your image
docker pull ghcr.io/yourorg/your-api:latest

# Run on the published container port (from portMappings)
docker run -d \
  --name my-api \
  --restart unless-stopped \
  -p 8080:8080 \
  -e DATABASE_URL=postgresql://user:pass@host.docker.internal:5432/db \
  ghcr.io/yourorg/your-api:latest
```

**Note:** The host port is already mapped by the platform. Inside the container, your API listens on the `containerPort` (e.g., 8080). The platform handles the host-side DNAT.

---

## Step 4 — Verify & Update

### Health check

```bash
curl http://<ip>:<hostPort>/health
# Routed: curl http://<instance-ip>:8080/health
# Shared: curl http://<host-ip>:30081/health
```

### Update

```bash
docker pull ghcr.io/yourorg/your-api:latest
docker stop my-api && docker rm my-api
docker run -d --name my-api --restart unless-stopped -p 8080:8080 ghcr.io/yourorg/your-api:latest
```

---

## Routing Modes

| Mode | `networkMode` | Public Access | API Access |
|------|---------------|---------------|------------|
| **Routed** | `routed` | `http://<instance-ip>:8080` | Direct on instance IP |
| **Shared** | `shared` | `http://<host-ip>:<hostPort>` | Via host port DNAT |

---

## Capability Profile

| CapSet | Use Case |
|--------|----------|
| `minimal` | No Docker access; static binaries only |
| `docker` | **Recommended** — full Docker, Docker Compose, DinD |
| `full` | Dedicated plans only — KVM, GPU, privileged |

---

## Monitoring & Maintenance

| Task                      | Command                                                    |
| ------------------------- | ---------------------------------------------------------- |
| View logs                 | `docker logs -f my-api`                                    |
| Restart                   | `docker restart my-api`                                    |
| Update image              | `docker pull ... && docker stop my-api && docker rm my-api && docker run ...` |
| Check health              | `docker ps` / dashboard health indicator                   |
| Resource usage            | Dashboard → Metrics or `df -h /var/lib/docker`             |

---

## Troubleshooting

### "Connection refused"

1. Confirm `docker ps` shows your container running.
2. Check `docker logs my-api` for startup errors.
3. Verify the container listens on the **containerPort** (e.g., 8080), not the hostPort.
4. Check host DNAT: `iptables -t nat -L -n | grep <hostPort>` on the node.

### "Permission denied" on Docker

Your instance must use `docker` or `full` capSet plan.

---

## Payment Verification

```bash
# Check payment + provisioning status
curl -sb "access-cookie=..." \
  https://api.nairacloud.com/v1/instances/<id>/payment-status

# Manual payment re-verification
curl -X POST -b "access-cookie=..." \
  https://api.nairacloud.com/v1/instances/<id>/verify-payment
```