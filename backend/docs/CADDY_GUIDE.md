# Caddy Reverse Proxy Guide

> **TL;DR** — Caddy is a production-grade reverse proxy with automatic HTTPS (Let's Encrypt). On NairaCloud, it handles TLS termination for your services so you never manage certificates manually.

## Node edge (compute hosts) — real TLS + tenant proxying

On a NairaCloud **compute node**, the helper makes public `:80`/`:443` reach the
tenant instance instead of answering a placeholder, and gives the node IP a
trusted Let's Encrypt certificate:

```bash
# On the node (as root), from the nairacloud checkout or /opt/nairacloud/scripts:
./scripts/node-edge-caddy.sh                    # auto-detect first nc-* container:80
./scripts/node-edge-caddy.sh 172.17.0.3:80      # explicit catch-all upstream
./scripts/node-edge-caddy.sh api.example.com 172.17.0.2:3000
                                                 # catch-all + named site
```

Critical rules:

1. The catch-all `:80` and the IP `:443` site both `reverse_proxy` the tenant
   upstream. Never answer public traffic locally — that is the old placeholder
   regression.
2. The node IP certificate is a Let's Encrypt **short-lived IP certificate**
   (Caddy >= 2.11) obtained with TLS-ALPN-01. HTTP-01 for Caddy itself is
   disabled so `/.well-known/acme-challenge/` is **forwarded to the instance**
   (in-guest cert-manager/acme.sh). Custom hostnames get on-demand TLS after
   their DNS A/AAAA points at this node.
3. Only add hostnames whose DNS points at **this** node. Domains that resolve to
   Vercel/Cloudflare/etc. will fail ACME here and break TLS for that name.
4. Customer DNAT port mapping (PublishPort) and a host Caddy that binds `*:80` /
   `*:443` share the same ports — prefer one model per hostname. If Caddy is
   active, its upstream is the source of truth for that port; do not also DNAT
   the same port to a different container.
5. Verify from the host and from outside — both must return the tenant body:

```bash
curl -sS http://<node-ip>/
curl -sS https://<node-ip>/          # trusted; issuer below must be Let's Encrypt
echo | openssl s_client -connect <node-ip>:443 2>/dev/null | openssl x509 -noout -issuer
```

---

## Why Caddy

| Feature          | Caddy                          | Nginx                          |
| ---------------- | ------------------------------ | ------------------------------ |
| HTTPS            | Automatic (Let's Encrypt)      | Manual certbot setup           |
| Config           | Simple Caddyfile               | Complex nginx.conf             |
| HTTP/2 & HTTP/3  | Enabled by default             | Requires manual config          |
| Compression       | Automatic (gzip)               | Manual config                   |
| WebSockets        | Native support                 | Requires manual config           |
| Maintenance       | Auto-renew TLS                 | Manual renewal                 |

---

## Installation

### From Docker (recommended)

```bash
ssh -p <port> root@<ip>

docker run -d \
  --name caddy \
  --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -v /root/Caddyfile:/etc/caddy/Caddyfile \
  -v caddy_data:/data \
  -v caddy_config:/config \
  caddy:2
```

### From native package

```bash
apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLO https://dl.cloudsmith.io/n/caddy/stable/gpg.key
curl -1sLO https://dl.cloudsmith.io/n/caddy/stable/debian.deb.txt
apt install -y caddy
systemctl enable --now caddy
```

---

## Caddyfile Basics

The Caddyfile is Caddy's configuration format — a simple, human-readable syntax.

### Basic site

```
your-domain.com {
    file_server
    encode gzip
}
```

This serves static files from `/usr/share/caddy` (Docker) or `/var/www` (native) over HTTPS with automatic TLS.

### Reverse proxy to a backend

```
api.your-domain.com {
    reverse_proxy backend:3000
}
```

### Multiple services on one host

```
your-domain.com {
    reverse_proxy frontend:3000
    @api {
        reverse_proxy backend:3000
    }
}
```

---

## Common Patterns

### 1. Static site + SPA fallback

```
your-domain.com {
    file_server
    try_files {path} /index.html
}
```

### 2. API gateway

```
api.your-domain.com {
    header {
        Access-Control-Allow-Origin *
        Access-Control-Allow-Methods GET, POST, PUT, DELETE
    }
    reverse_proxy backend:8080
}
```

### 3. WebSocket proxy

```
ws.your-domain.com {
    reverse_proxy ws-server:8080 {
        transport http {
            response_header Connection ""
        }
    }
}
```

### 4. Load-balanced backends

```
your-domain.com {
    reverse_proxy {
        to backend1:3000 backend2:3000
        health_path /health
        health_interval 5s
    }
}
```

### 5. Path-based routing

```
your-domain.com {
    @app {
        uri /api/*
    }
    reverse_proxy @app backend:3000
    file_server
}
```

### 6. TLS-ALPN challenge (if port 80 is unavailable)

```
your-domain.com {
    reverse_proxy backend:3000
    tls you@example.com  # Uses TLS-ALPN on port 443 instead of HTTP-01 on port 80
}
```

### 7. Custom TLS (manual cert)

```
your-domain.com {
    tls /path/to/cert.pem /path/to/key.pem
    reverse_proxy backend:3000
}
```

---

## Docker Compose Example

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

  frontend:
    image: ghcr.io/yourorg/frontend:latest
    restart: unless-stopped

  backend:
    image: ghcr.io/yourorg/backend:latest
    restart: unless-stopped
    environment:
      DATABASE_URL: "postgresql://user:pass@db:5432/app"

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
  caddy_config:
  pg_data:
```

**Caddyfile:**

```
your-domain.com {
    encode gzip
    reverse_proxy frontend:3000
    @api { reverse_proxy backend:3000 }
}
```

Launch:

```bash
docker compose up -d
```

---

## Inspecting TLS / Certificates

```bash
# Inside the instance:
docker exec caddy caddy fmt --overwrite /etc/caddy/Caddyfile
docker exec caddy caddy reload

# Check certificate info:
curl -sI https://your-domain.com | grep -i "server\|strict-transport"

# View Caddy logs:
docker logs caddy
```

---

## Troubleshooting

| Problem                | Solution                                                       |
| ---------------------- | ------------------------------------------------------------- |
| "tls: unknown certificate" | DNS not propagated or A record wrong. Verify with `dig +short your-domain.com`. |
| ACME rate limit (50/wk)  | Let's Encrypt limit: 5 duplicate certs per week. Use staging (`@staging` label) during testing. |
| Port 80 conflict         | Another service uses port 80. Use `tls you@example.com` for TLS-ALPN on 443. |
| Caddy not starting       | `docker logs caddy` — check volume mounts for Caddyfile.      |
| HTTP→HTTPS redirect loop | Ensure only one proxy terminates TLS; don't double-HTTPS.     |
| WebSocket disconnects    | Add `transport http { response_header Connection "" }` to reverse_proxy. |

---

## Caddy vs host DNAT (PublishPort)

Two supported patterns — pick one per hostname:

### A) Caddy inside the instance (recommended for most customers)

Publish ports 80/443 (or a high host port) via dashboard Networking. Run Caddy in the guest. Flow:

```
Internet → Host DNAT (PublishPort) → Instance :80/:443 → guest Caddy → Backend
```

ACME HTTP-01 needs the published HTTP port to reach the guest without a host proxy stealing the challenge. Use `{ auto_https disable_redirects }` + an explicit `http://` block if you customize redirects (see node-edge section above).

### B) Caddy on the compute node (ops / multi-hostname edge)

Use only for hostnames whose DNS A/AAAA points at the **node**. Install with:

```bash
# Forward :80/:443 to the tenant; auto-detect the first nc-* container.
/opt/nairacloud/scripts/node-edge-caddy.sh
# Optional named site (catch-all still proxies the detected tenant):
/opt/nairacloud/scripts/node-edge-caddy.sh api.example.com 172.17.0.2:3000
```

The helper binds `*:80`/`*:443` and forwards to the tenant, so **do not also
DNAT those ports to a different container** on the same node. The node IP gets a
Let's Encrypt short-lived IP certificate automatically; named sites get normal
automatic HTTPS. Do **not** add domains that resolve to Vercel/Cloudflare/etc. —
ACME will fail on this host and TLS for that name breaks. If a tenant owns
80/443 via DNAT instead, do not start host Caddy.

See also: `backend/docs/METYS_SCOUTBEE.md` for the `api.metysai.xyz` host-edge case.

---

## Security Notes

- Caddy auto-renews TLS certificates (every 60 days).
- Use `encode gzip` to compress responses.
- Set appropriate CORS headers for API endpoints.
- Never expose databases or internal services directly — proxy through Caddy with auth or IP allowlisting.
- The `caddy_data` volume must persist across container restarts for TLS session resumption.
- Never 308-redirect `/.well-known/acme-challenge/*` — that permanently blocks HTTP-01 issuance.
