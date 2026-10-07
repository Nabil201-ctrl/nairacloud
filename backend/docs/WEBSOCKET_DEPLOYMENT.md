# WebSocket Deployment on NairaCloud

> **TL;DR** — Provision an instance with port 443 (WSS) published (~30 s), SSH in, run your WebSocket server in a container (~2 min) behind Caddy for TLS termination. Total: **~5 minutes**.

---

## Overview

WebSockets on NairaCloud run inside a Docker container on your instance. Because NairaCloud blocks port 25 egress and cloud metadata, the instance is secure-by-default. TLS (WSS) is handled by Caddy, which auto-provisions Let's Encrypt certificates.

---

## Prerequisites

- An instance with ports 80 and 443 published (or at least 443).
- A domain name pointed at your server's public IP.
- Your WebSocket server container image.

---

## Step 1 — Provision an Instance (30 seconds)

Use the dashboard or API:

```bash
# Via API — use a plan with portMappings for 443
curl -X POST https://api.nairacloud.com/v1/instances \
  -H "Content-Type: application/json" \
  -b "access-cookie=..." \
  -d '{
    "planId": "plan_websocket_1gb",
    "hostname": "ws-server",
    "image": "ubuntu-24.04",
    "imageType": "os",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll until `status` is `RUNNING`, note the IP and SSH port — you'll also see the assigned host port for 443 in `portMappings`.

---

## Step 2 — SSH Into Your Instance

```bash
ssh -p <sshPort> root@<ip>
```

---

## Step 3 — Deploy Your WebSocket Server

### Example: Node.js WebSocket server

```bash
mkdir -p ~/apps/ws && cd ~/apps/ws
```

**docker-compose.yml:**

```yaml
version: "3.9"

services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data
    depends_on:
      - ws

  ws:
    image: ghcr.io/yourorg/ws-server:latest
    restart: unless-stopped
    environment:
      - REDIS_URL=redis://redis:6379
      - NODE_ENV=production
    networks:
      - wsnet

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    volumes:
      - redis_data:/data

volumes:
  caddy_data:
  redis_data:

networks:
  wsnet:
```

**Caddyfile:**

```
ws.your-domain.com {
    reverse_proxy ws:8080 {
        transport http {
            response_header Connection ""
        }
    }
}
```

> **TLS note:** Caddy requires port 80 to be available for the ACME HTTP-01 challenge. Ensure port 80 is published and not in use by another service. If port 80 is taken, use the DNS challenge variant — see [Caddy Guide](CADDY_GUIDE.md).

### Launch

```bash
docker compose up -d
```

---

## Step 4 — Point Your Domain

At your DNS registrar, create an **A record** for `ws.your-domain.com` pointing at your server's public IP. DNS typically propagates within minutes.

---

## Step 5 — Verify

```bash
# Check Caddy TLS status
curl -sI https://ws.your-domain.com

# Test WebSocket connection (inside the instance)
apt install -y websocat 2>/dev/null || true
curl -s -i -N -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: $(openssl rand -base64 16)" \
  https://ws.your-domain.com/
```

---

## Common WebSocket + Caddy Configurations

### WSS-only (no port 80)

If you can't publish port 80, use the TLS-ALPN ACME challenge in Caddy:

```
ws.your-domain.com {
    reverse_proxy ws:8080
    tls you@example.com  # TLS-ALPN challenge on port 443
}
```

### Path-based routing

```
your-domain.com/ws/ {
    reverse_proxy ws:8080
}
your-domain.com/ {
    file_server
}
```

### Sticky sessions (load-balanced WebSocket)

```
ws.your-domain.com {
    reverse_proxy {
        to ws1:8080 ws2:8080
        transport http {
            response_header Connection ""
        }
    }
}
```

---

## Troubleshooting

| Problem                  | Solution                                                              |
| ------------------------ | --------------------------------------------------------------------- |
| WS connection fails over 443 | Check Caddy logs: `docker logs <caddy-container>`. Verify ACME succeeded. |
| "Connection reset"       | Ensure Caddy sets `Connection ""` in the transport header.            |
| ACME challenge fails     | Confirm port 80 or 443 is published and DNS A record resolves.        |
| CORS error on WS         | Set `Origin` allowed origins in your WS server config.                |
| Rate limited by ACME     | Let's Encrypt limits to 5 duplicate certs per week per domain.        |

---

## Security Notes

- WebSocket servers should validate the `Origin` header to prevent unauthorized cross-origin connections.
- Use WSS (WebSocket Secure) — never plain WS on port 80 in production.
- Enable authentication tokens for WebSocket handshake if your app requires it.
- Monitor connection counts via `docker stats` to detect abuse.
