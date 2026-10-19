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

**Choose a plan with `capSet: docker` (Docker-in-Docker support) and `networkMode: routed` for a dedicated public IPv4, or `shared` for port-based access.**

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard (GUI)

1. Go to **Instances → Create**.
2. Choose a plan (recommended: **Docker** / `capSet: docker` for DinD support, `networkMode: routed` for dedicated public IPv4).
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

Poll until `status` becomes `RUNNING` (use the new **payment-status** endpoint):

```bash
INSTANCE_ID="<instance-id>"
while :; do
  result=$(curl -sb "access-cookie=..." \
    https://api.nairacloud.com/v1/instances/$INSTANCE_ID/payment-status 2>/dev/null)
  status=$(echo "$result" | jq -r '.instanceStatus')
  echo "$status"
  [ "$status" = "RUNNING" ] && break || sleep 5
done

# Get instance details including public IP and port mappings
curl -sb "access-cookie=..." \
  https://api.nairacloud.com/v1/instances/$INSTANCE_ID \
  | jq '.ip, .sshPort, .portMappings, .capSet, .networkMode'
```

**Key response fields:**

| Field        | Description                                           |
| ------------ | ----------------------------------------------------- |
| `ip`         | **Routed plans**: instance's public IPv4. **Shared plans**: host node public IP. |
| `sshPort`    | Published SSH port on the host (e.g., `22003`).       |
| `portMappings` | Array of `{hostPort, containerPort}` for extra ports. |
| `capSet`     | `minimal` / `docker` / `full` — capability profile.   |
| `networkMode`| `routed` (dedicated public IP) or `shared` (host port). |

---

## Step 2 — SSH Into Your Instance

**Routed plans (dedicated public IP):**
```bash
ssh root@<ip>
# Example: ssh root@185.0.0.11
# SSH runs on port 22 directly on your instance's public IP
```

**Shared plans (host port):**
```bash
ssh -p <sshPort> root@<ip>
# Example: ssh -p 22003 root@62.171.155.107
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

### Routed Plans (Dedicated Public IP)

Point your DNS **directly at the instance's public IP** (`ip` field from instance response):

| Record | Name            | Value       |
| ------ | --------------- | ----------- |
| A      | `@`             | `<instance-ip>` |
| A      | `www`           | `<instance-ip>` |

The instance listens on **its own IP:80/443**. No host-level DNAT needed.

### Shared Plans (Host Port)

Point DNS at the **host node IP** (`ip` field from instance response):

| Record | Name            | Value       |
| ------ | --------------- | ----------- |
| A      | `@`             | `<host-ip>` |
| A      | `www`           | `<host-ip>` |

The host DNATs ports 80/443 to the instance's host ports.

### Host-level DNAT (if your plan did not pre-publish 80/443)

If your plan's `portMappings` did not include ports 80 and 443, add them via **rebuild**:

```bash
curl -X POST "https://api.nairacloud.com/v1/instances/<id>/action" \
  -b "access-cookie=..." \
  -d '{"action":"REBUILD","portMappings":[
    {"hostPort":0,"containerPort":80},
    {"hostPort":0,"containerPort":443},
    {"hostPort":0,"containerPort":22}
  ]}'
```

The returned `portMappings` give you the actual host ports for DNS/DNAT.

---

## Routing Modes Explained

| Mode | `networkMode` | Public IP | SSH Access | Service Ports | Use Case |
|------|---------------|-----------|------------|---------------|----------|
| **Routed** | `routed` | **Dedicated IPv4** (e.g., `185.0.0.11`) | `ssh root@185.0.0.11` (port 22) | Instance IP:80/443 directly | Production apps, dedicated IP |
| **Shared** | `shared` | Host node IP (e.g., `62.171.155.107`) | `ssh -p 22003 root@62.171.155.107` | Host port (e.g., `62.171.155.107:30081`) | Cost-optimized, IPv4 conservation |

---

## Caddyfile for Routed vs Shared

**Routed (instance IP:80/443):**
```
your-domain.com {
    encode gzip
    reverse_proxy frontend:3000
    @api {
        reverse_proxy backend:3000
    }
}
```

**Shared (host port):**
```
your-domain.com {
    encode gzip
    reverse_proxy frontend:3000
    @api {
        reverse_proxy backend:3000
    }
}
# Caddy config is identical — it binds to 80/443 inside the container.
# The platform handles the routing difference at the host level.
```

### Launch

```bash
cd /root/webapp
docker compose up -d --build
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

## Capability Profile & Security

Your instance's security profile is determined by the plan's `capSet`:

| CapSet | Rootfs | AppArmor | no-new-privileges | DinD | Use Case |
|--------|--------|----------|-------------------|------|----------|
| `minimal` | Read-only | Custom profile | Yes | No | Untrusted, CI, shared |
| `docker` | Writable | unconfined (seccomp) | No | **Yes** | Apps, Docker Compose, DinD |
| `full` | Writable | unconfined | No | Yes | KVM, GPU, dedicated |

See **[Security Model](SECURITY_MODEL.md)** for full details.

---

## Monitoring & Maintenance

| Task                      | Command                                                    |
| ------------------------- | ---------------------------------------------------------- |
| View service logs         | `docker compose logs -f`                                   |
| Restart all services      | `docker compose restart`                                   |
| Update to latest images   | `docker compose pull && docker compose up -d`              |
| Rebuild instance image    | Dashboard → Rebuild → select new OS image                    |
| Check instance health     | `docker ps` / dashboard health indicator                     |
| View resource usage       | Instance → Metrics tab (or Usage → Instance metrics), or SSH `df -h /var/lib/docker` |

---

## Troubleshooting

### "Connection refused" on port 80/443

1. Confirm `docker compose ps` shows Caddy running.
2. Check `docker logs <caddy>` for ACME errors.
3. Verify DNS A record resolves to the **instance IP (routed)** or **host IP (shared)** (`dig +short your-domain.com`).
4. Check host-level iptables DNAT rules: `iptables -t nat -L -n` on the node.

### "Permission denied" on Docker commands

Your instance must use a `docker` or `full` capSet plan. Re-provision with a plan that supports Docker-in-Docker.

### TLS stuck in staging

Caddy uses Let's Encrypt by default. If DNS is not yet propagated, ACME will fail. Wait for TTL expiry, then `docker compose restart caddy`.

### Read-only filesystem errors

On `minimal` capSet plans, the root filesystem is **read-only**. Persistent data **must** go in:
- Named volumes (`volumes:` in docker-compose.yml)
- `/var/lib/docker` (the instance's dedicated disk image)
- tmpfs mounts: `/tmp`, `/dev/shm`, `/run`, `/var/run`

---

## Payment Verification & Instance Status

New endpoints for tracking provisioning:

```bash
# Check payment + provisioning status
curl -sb "access-cookie=..." \
  https://api.nairacloud.com/v1/instances/<id>/payment-status

# Response:
# {
#   "instanceStatus": "RUNNING|PROVISIONING|WAITLISTED|ERROR",
#   "paymentStatus": "PENDING|SUCCESS|FAILED",
#   "verified": true,
#   "provisioned": true
# }

# Manual payment re-verification (if stuck)
curl -X POST -b "access-cookie=..." \
  https://api.nairacloud.com/v1/instances/<id>/verify-payment

# Polling example (every 5s)
while :; do
  curl -sb "access-cookie=..." \
    https://api.nairacloud.com/v1/instances/$INSTANCE_ID/payment-status \
    | jq '.instanceStatus, .verified, .provisioned'
  sleep 5
done
```

---

## Security Notes for Customers

- **SMTP (port 25) egress is blocked** — use your provider's SMTP relay (port 587/465).
- **Cloud metadata (169.254.169.254) is blocked** — no IMDS access.
- **Control plane IP is blocked** — instance cannot reach platform APIs directly.
- **Root filesystem is read-only** on `minimal` capSet plans — persistent data **must** go in volumes or `/var/lib/docker`.
- **SSH is keys-only** — root password set only for break-glass console access.
- **Egress to control plane is restricted** — use platform DNS for service discovery.

See **[Security Model](SECURITY_MODEL.md)** for complete details.