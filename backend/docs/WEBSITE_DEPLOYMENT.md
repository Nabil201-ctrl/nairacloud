# Deploying a Static Website / SPA on NairaCloud

> **TL;DR** — Provision a minimal instance (~30 s), SSH in, run Caddy + static files (~2 min). Total: **~10 minutes** (including DNS).

---

## Prerequisites

| What         | How to get it                                                          |
| ------------ | ---------------------------------------------------------------------- |
| NairaCloud account | Sign up at `https://api.nairacloud.com`.                           |
| SSH key      | `ssh-keygen -t ed25519` → upload public key in the dashboard.          |
| Static files | Built output (e.g., `dist/`, `build/`, `public/`).                     |
| Domain name  | Register via Namecheap, Cloudflare, etc.                               |

**Recommended plan:** `capSet: minimal`, `networkMode: routed` for dedicated IP, or `shared` for cost savings.

---

## Step 1 — Provision an Instance (30 seconds)

### Via Dashboard

1. Go to **Instances → Create**.
2. Choose a minimal plan (e.g., 1 vCPU, 1 GB RAM, 10 GB storage, `capSet: minimal`).
3. Set hostname, e.g. `my-website`.
4. Select your SSH key.
5. Click **Create**.

### Via API

```bash
curl -X POST https://api.nairacloud.com/v1/instances \
  -H "Content-Type: application/json" \
  -b "access-cookie=..." \
  -d '{
    "planId": "plan_minimal_1gb",
    "hostname": "my-website",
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

## Step 2 — SSH & Deploy

### SSH

```bash
# Routed plan
ssh root@<instance-ip>

# Shared plan
ssh -p <sshPort> root@<host-ip>
```

### Deploy static files with Caddy

```bash
# Create site directory
mkdir -p /var/www/html

# Copy your built files (scp, rsync, git clone, etc.)
scp -r ./dist/* root@<ip>:/var/www/html/
# Or inside instance:
git clone https://github.com/yourorg/your-site.git /var/www/html

# Run Caddy
docker run -d \
  --name caddy \
  --restart unless-stopped \
  -p 80:80 \
  -p 443:443 \
  -v /var/www/html:/usr/share/caddy \
  -v caddy_data:/data \
  -v caddy_config:/config \
  caddy:2-alpine
```

### Caddyfile (auto-HTTPS, ACME-safe)

Publish **80 and 443** (or a high host port mapped to guest 80/443) via dashboard
Networking **before** expecting Let's Encrypt to succeed. Do not 308-redirect
`/.well-known/acme-challenge/*`.

```bash
cat > /etc/caddy/Caddyfile <<'EOF'
{
	auto_https disable_redirects
}

http://your-domain.com {
	@acme path /.well-known/acme-challenge/*
	handle @acme {
		# Caddy's ACME solver intercepts real tokens
		respond "ok" 200
	}
	handle {
		redir https://{host}{uri} 308
	}
}

your-domain.com {
	root * /usr/share/caddy
	encode gzip
	file_server
	try_files {path} {path}/ /index.html
}
EOF

docker restart caddy
```

Full patterns: [`CADDY_GUIDE.md`](./CADDY_GUIDE.md).

---

## Step 3 — Map Your Domain

**Routed plan (dedicated IP):**
| Record | Name | Value |
|--------|------|-------|
| A      | `@`  | `<instance-ip>` |
| A      | `www`| `<instance-ip>` |

**Shared plan (host IP):**
| Record | Name | Value |
|--------|------|-------|
| A      | `@`  | `<host-ip>` |
| A      | `www`| `<host-ip>` |

Point DNS at the address that actually receives PublishPort / DNAT traffic.
Caddy auto-provisions TLS via Let's Encrypt (ACME HTTP-01) once HTTP reaches the guest.

---

## Routing Modes

| Mode | Public IP | Access |
|------|-----------|--------|
| **Routed** | Dedicated IPv4 | `https://your-domain.com` → instance IP |
| **Shared** | Host node IP | `https://your-domain.com` → host DNAT |

---

## Capability Profile

| CapSet | When to Use |
|--------|-------------|
| `minimal` | **Recommended** — static files only, max isolation, read-only rootfs |
| `docker` | Need Docker Compose or build tools |
| `full` | Dedicated plans only |

---

## Step 4 — Verify

```bash
curl -I https://your-domain.com
# Should return 200 with TLS
```

---

## Timing Summary

| Step                  | Duration |
| --------------------- | -------- |
| Instance provisioning | ~30 s    |
| SSH + file copy       | ~1 min   |
| Caddy start + TLS     | ~30 s    |
| DNS propagation       | 5–45 min |
| **Total**             | **~10 min** |

---

## Capability Profile

| CapSet | When to Use |
|--------|-------------|
| `minimal` | **Recommended** — static files only, max isolation |
| `docker` | Need build tools (npm run build) inside instance |
| `full` | Dedicated plans only |

---

## Security Notes

- **Read-only rootfs** on `minimal` — static files in `/var/www/html` (bind-mounted volume).
- **TLS auto-provisioned** by Caddy via Let's Encrypt.
- **Egress restrictions** apply — no SMTP, no metadata, no control plane access.
- **DNS A record** must point to instance IP (routed) or host IP (shared).

---

## Payment Verification

```bash
curl -sb "access-cookie=..." \
  https://api.nairacloud.com/v1/instances/<id>/payment-status
```