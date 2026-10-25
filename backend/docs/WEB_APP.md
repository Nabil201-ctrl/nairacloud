# Deploying a Web App on NairaCloud

> **TL;DR** — Provision an instance (~30 s), SSH in, run your frontend/backend stack
> behind one internal port (~5 min), set that port as the website origin, and open the
> HTTPS URL. No DNS record or public TLS setup is required for the platform name.

---

## Prerequisites

| What | How to get it |
| --- | --- |
| NairaCloud account | Sign up at `https://www.nairacloud.xyz`. |
| SSH key pair | `ssh-keygen -t ed25519`, then upload the public key in the dashboard. |
| Container images | Pushed to Docker Hub, GitHub Container Registry, or another registry. |
| Capability profile | `docker` if you want Docker Compose / DinD. |

A custom domain is optional. Every instance gets a public HTTPS URL on creation.

---

## Step 1 — Provision an Instance

### Via dashboard

1. Go to **Instances → Create**.
2. Pick a plan with the `docker` capability profile.
3. Set a hostname, for example `my-webapp`.
4. Select your SSH key and create the instance.

### Via API

```bash
curl -X POST https://api.nairacloud.xyz/v1/instances \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer nc_live_..." \
  -d '{
    "planId": "plan_standard",
    "hostname": "my-webapp",
    "image": "ubuntu-24.04",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll until `instanceStatus` is `RUNNING`:

```bash
INSTANCE_ID="<instance-id>"
while :; do
  result=$(curl -s -H "Authorization: Bearer nc_live_..." \
    "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/payment-status")
  status=$(echo "$result" | jq -r '.instanceStatus')
  echo "$status"
  [ "$status" = "RUNNING" ] && break || sleep 5
done
```

Useful response fields:

| Field | Meaning |
| --- | --- |
| `hostname` | Instance name; part of the public website host. |
| `websiteUrl` / `routes[]` | `https://<hostname>.nairacloud.xyz` (plus other labeled sites) |
| `webOriginPort` | In-instance port the edge proxies (default 80). |
| `sshPort` | Unique host port mapped to guest SSH. |
| `node.ip` | Public IPv4 of the node. |
| `portMappings` | Extra published TCP ports (SSH is the first entry). |
| `capSet` | `minimal` / `docker` / `full`. |

---

## Step 2 — SSH Into the Instance

```bash
ssh -p <sshPort> root@<node-ip>
```

The dashboard's connect line already has the exact address and port. Verify Docker
if your plan uses the `docker` profile:

```bash
docker info
docker ps
```

---

## Step 3 — Deploy the Stack

The node edge owns public ports 80/443. Inside the instance, run one HTTP listener
on a high port (for example `8080`) and let the platform route to it.

### Option A — one container, one origin

If your app already serves both frontend and API on one port, skip the guest proxy:

```yaml
services:
  app:
    image: ghcr.io/yourorg/app:latest
    restart: unless-stopped
    ports:
      - "8080:3000"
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

Set the website origin port to `8080`.

### Option B — frontend + backend behind an internal Caddy

Use this when the frontend and API are separate images. Caddy listens on `:8080`
inside the instance; the platform edge terminates public TLS.

```yaml
services:
  proxy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
    depends_on:
      - frontend
      - backend

  frontend:
    image: ghcr.io/yourorg/frontend:latest
    restart: unless-stopped

  backend:
    image: ghcr.io/yourorg/backend:latest
    restart: unless-stopped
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
  caddy_data:
  pg_data:
```

`Caddyfile`:

```text
:8080 {
    encode gzip
    handle /api/* {
        reverse_proxy backend:3000
    }
    handle {
        reverse_proxy frontend:3000
    }
}
```

Do **not** map `80:80` or `443:443` in the compose file. Those ports belong to the
node edge, and publishing them inside the guest serves no purpose.

### Launch

```bash
cd /root/webapp
docker compose up -d --build
```

Check the origin locally:

```bash
curl -s http://127.0.0.1:8080/health
```

---

## Step 4 — Set the Origin Port

In the dashboard:

1. Open the instance → **Networking**.
2. In **Networking → Sites**, set the `web` origin to `8080` (or add a labeled site).
3. Save.
4. Open the **HTTPS URL**.

Or via the API:

```bash
curl -X PATCH "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/web-origin" \
  -H "Authorization: Bearer nc_live_..." \
  -H "Content-Type: application/json" \
  -d '{"originPort":8080}'
```

Verify from anywhere:

```bash
curl -s https://<hostname>.nairacloud.xyz/health
```

The app receives `Host`, `X-Forwarded-For`, `X-Forwarded-Host`, and
`X-Forwarded-Proto`. Enable your framework's "trust proxy" setting so generated
URLs and client IPs are correct.

---

## Step 5 — Optional: Custom Domain

1. Point an **A record** at the node's public IPv4 (`node.ip`).
2. Keep it **DNS-only** if your provider proxies traffic (Cloudflare orange cloud).
3. Attach the hostname under **Custom domain** in the Networking tab.
4. The platform issues TLS automatically.

```
Internet → node edge (:80/:443, TLS) → instance origin (:8080) → your proxy/app
```

You can attach multiple custom domains to one instance. They all reach the same
origin port.

---

## Routing model

| Access | Address | Notes |
| --- | --- | --- |
| Website | `https://{hostname}.nairacloud.xyz` (web) / `https://{label}-{hostname}.nairacloud.xyz` | Default `web`; multi-site supported. |
| Custom domain | `https://your-domain.com` | A record to node IP + attach in dashboard. |
| SSH | `ssh -p <sshPort> root@<node-ip>` | Unique port per instance. |
| Raw TCP | `tcp://<node-ip>:<hostPort>` | **Publish a TCP port**; not for websites. |

Many instances on one node can each host a site. The bare node IP returns 404 when
more than one site exists, so traffic always goes to an explicit Host.

---

## Timing summary

| Step | Duration |
| --- | --- |
| Instance provisioning | ~30 s |
| SSH + compose launch | ~1–5 min (first image pull) |
| Origin port + route | ~5 s |
| First TLS certificate | a few seconds |
| Custom domain DNS | 5–45 min |

Subsequent deploys are usually a pull + restart (~1 minute).

---

## Capability profile & security

| CapSet | Rootfs | DinD | Use case |
| --- | --- | --- | --- |
| `minimal` | Read-only | No | Static files, single binaries |
| `docker` | Writable | Yes | Compose, app containers |
| `full` | Writable | Yes | KVM/GPU/dedicated only |

See [SECURITY_MODEL.md](./SECURITY_MODEL.md) for the full model.

---

## Troubleshooting

### `502 Bad Gateway`

1. Confirm the container is running: `docker compose ps`.
2. Confirm something listens on the origin port: `curl -s http://127.0.0.1:8080`.
3. Confirm the app binds `0.0.0.0`, not `127.0.0.1`.
4. Re-save the origin port in **Networking** if you changed it.

### `404 no site on this host`

Use the exact HTTPS URL from the dashboard. The bare node IP is not a site address
when the node hosts multiple instances.

### TLS / custom domain

- `dig +short your-domain.com` must include the node IP.
- Remove proxy mode (Cloudflare orange cloud) until the certificate is issued.
- The platform edge handles certificates; do not run certbot or Caddy on 80/443 in
  the guest.

### Docker permission denied

Use a plan with the `docker` or `full` capability profile.

### Read-only filesystem errors

On `minimal`, the root filesystem is read-only. Put persistent data in a named
volume, `/var/lib/docker`, or a tmpfs mount.

---

## Security notes for customers

- **SMTP (port 25) egress is blocked** — use a relay on 587/465.
- **Cloud metadata (169.254.169.254) is blocked.**
- **Control plane is unreachable from instances.**
- **Inter-instance traffic is blocked.**
- **Public TLS terminates at the node edge**, not in your container.
- **Never publish 80/443 from the guest** — the edge owns them.
- **The sslip.io URL is public**, not an authentication secret.
