# Metys AI (ScoutBee) + IPA on NairaCloud

Runtime guide for the ScoutBee NestJS API and IPA FastAPI stack hosted on shared DinD instance **metys-ai**.

## Endpoints (public)

| URL | Backend |
|-----|---------|
| `https://api.metysai.xyz/` | ScoutBee (`metis-backend:3000`) via Caddy |
| `https://api.metysai.xyz/health` | ScoutBee health JSON |
| `http://api.metysai.xyz:3000/health` | Direct DNAT to ScoutBee (no TLS) |
| `https://www.metysai.xyz/api` | Customer API docs + key dashboard (Vercel `scout-bee`) |
| `https://admin.metysai.xyz` | Admin Next.js portal on Vercel project `metys-admin` |

IPA is **not** published on a public hostname. ScoutBee calls it privately:

- `http://host.docker.internal:8000` (compose `METYS_API_URL`)
- `http://ipa-backend:8000` (Docker DNS on `metis_net`)

IPA health (inside instance): `GET http://127.0.0.1:8000/health` → `{"status":"ok","service":"ipa-iasystem",...}`

## Metys AI API (customer docs)

User-facing docs live at **https://www.metysai.xyz/api** (source: `Frontend/scoutbee/app/api/page.tsx` in `Nabil201-ctrl/ScoutBee`).

### Discover

`POST /api/v1/discover`

Authentication:

```
Authorization: Bearer YOUR_API_KEY
```

Request:

```json
{
  "query": "construction companies that may need digital marketing",
  "location": "Abuja, Nigeria",
  "limit": 10
}
```

| Parameter | Required | Description |
|-----------|----------|-------------|
| `query` | Yes | What you want Metys to discover |
| `location` | Yes | Where you want to search |
| `limit` | No | Maximum number of results |

Successful response shape:

```json
{
  "success": true,
  "total_results": 2,
  "results": [
    {
      "business_name": "Example Company",
      "address": "Abuja, Nigeria",
      "phone": "+234...",
      "description": "Construction company...",
      "website": "https://example.com",
      "social_link": "https://instagram.com/...",
      "linkedin": "https://linkedin.com/...",
      "google_maps": "https://maps.google.com/...",
      "opportunity_level": "High"
    }
  ]
}
```

Missing fields may be `null`. Usage is billed against the Metys account balance.

Common errors: `400` invalid request, `401` invalid/missing key, `402` insufficient balance, `429` too many requests, `500` server error.

Quick start: Create account → Generate API key → Fund account → `POST /api/v1/discover` → Read results.



## Admin portal (`admin.metysai.xyz`)

- **Hosted on Vercel** project `metys-admin` (`prj_MWIN1Xq1F820EB6ZLJgAVG1k9oE0`), Root Directory `Frontend/scoutbee`, aliases `https://admin.metysai.xyz` and `https://metys-admin.vercel.app`.
- Source: `Frontend/scoutbee/app/admin/page.tsx` in GitHub `Nabil201-ctrl/ScoutBee` (calls `GET ${NEXT_PUBLIC_API_URL}/admin/stats` with `credentials: "include"`).
- Nest `GET /admin/stats` is real Mongo aggregates via `AdminService` (users, leads, saved_leads, search_jobs, exports, token_purchases, api_keys, recent searches). `AdminGuard` requires `user.isAdmin`.
- Nest `CORS_ORIGINS` must include `https://admin.metysai.xyz` and `https://metys-admin.vercel.app` (Backend `.env`) or browser login from the admin origin gets `403 Cross-origin request rejected`.
- Session cookie `metis_session` is `httpOnly` + `secure` + `sameSite=none` in production so the Vercel admin origin can call `api.metysai.xyz`.
- Admin login: `abubakar.nabil.210@gmail.com` (isAdmin). Password is in operator memory (`/root/.kilo/memory.md`), not this doc.
- Cluster compose still has an optional `admin` service (`metis-admin:3001`) for local/fallback builds; production DNS for `admin.metysai.xyz` points at Vercel (remove any host A record to `62.171.155.107`). Caddy may still have an `admin.metysai.xyz` block — unused while DNS is on Vercel.
- Disable Vercel Deployment Protection / SSO on `metys-admin` so the public login page is reachable.

## Topology

```
Internet
   │  DNS: api.metysai.xyz → 62.171.155.107
   ▼
Main-node-1 (vmi3631643)
   iptables DNAT 80/443 → instance :80/:443
   iptables DNAT 3000   → instance :3000
   SSH publish     22003 → instance :22
   │
   ▼
Instance nc-cmuwe1mv0d7osncb7r7mea (DinD, hostname metys-ai)
   docker compose on metis_net:
     devlaws-caddy   :80/:443  → reverse_proxy metis-backend:3000
     metis-backend   :3000     ScoutBee / Metys NestJS
     ipa-backend     :8000     IPA FastAPI
```

### Paths inside the instance

| Path | Contents |
|------|----------|
| `/root/ScoutBee` | Nest app + `docker-compose.yml` |
| `/root/IPA_IAsytem` | FastAPI app + compose |
| `/root/caddy` | `Caddyfile` + compose (`devlaws-caddy`) |

### Access

| Target | How |
|--------|-----|
| Instance shell | `ssh -p 22003 root@62.171.155.107` (password `Simple.dev/.1`) |
| Main-node-1 | `ssh root@62.171.155.107` port 22 (password `isonines`) |
| Control plane | vmi3538589 — NairaCloud API host |

## Compose commands (on the instance)

```bash
docker network inspect metis_net >/dev/null || docker network create metis_net

cd /root/IPA_IAsytem && docker compose up -d --build
cd /root/ScoutBee    && docker compose up -d --build
cd /root/caddy       && docker compose up -d
```

Health checks:

```bash
curl -sS http://127.0.0.1:8000/health
curl -sS http://127.0.0.1:3000/health
curl -sS https://api.metysai.xyz/health
```

## App fixes applied (2026-10-06)

1. **Nest DI** — `AdminController` had `@UseGuards(JwtAuthGuard)` while `JwtAuthGuard` is already a global `APP_GUARD`. Nest tried to construct it inside `AdminModule` without `ApiKeysService`. Removed the controller-level decorator; image rebuilt.
2. **Port conflict** — do not run a second native `node dist/main` alongside compose; it binds `:3000` and blocks `metis-backend` publish.
3. **Public HTTP/S** — DNS A for `api.metysai.xyz` → node IP. Prefer host Caddy
   (`/etc/caddy/Caddyfile` → `reverse_proxy <metys-container-ip>:3000`) with
   ACME-safe redirects (`auto_https disable_redirects`), **or** PublishPort DNAT
   into nested Caddy — not both fighting for `*:80`/`*:443`. Apex/www
   `metysai.xyz` resolve to Vercel; do not ask this node's Caddy for their certs.

## Host DNAT (workaround until Phase B)

On Main-node-1, for instance IP `172.17.0.2` (confirm with `docker inspect`):

```bash
IP=$(docker inspect -f '{{range.NetworkSettings.Networks}}{{.IPAddress}}{{end}}' nc-cmuwe1mv0d7osncb7r7mea)

# NOTE: always scope these with `! -i docker0`. An unscoped DNAT rule (in DOCKER
# or PREROUTING) also matches the INSTANCE'S OWN outbound traffic to these ports
# (e.g. container -> 1.1.1.1:80) and redirects it back into the container,
# silently breaking outbound HTTP/HTTPS + ACME for the instance.
iptables -t nat -C DOCKER ! -i docker0 -p tcp --dport 80  -j DNAT --to-destination ${IP}:80  2>/dev/null || \
  iptables -t nat -A DOCKER ! -i docker0 -p tcp -m tcp --dport 80  -j DNAT --to-destination ${IP}:80
iptables -t nat -C DOCKER ! -i docker0 -p tcp --dport 443 -j DNAT --to-destination ${IP}:443 2>/dev/null || \
  iptables -t nat -A DOCKER ! -i docker0 -p tcp -m tcp --dport 443 -j DNAT --to-destination ${IP}:443

# ACCEPT must sit BEFORE the DOCKER catch-all DROP
iptables -C DOCKER -d ${IP}/32 ! -i docker0 -o docker0 -p tcp --dport 80  -j ACCEPT 2>/dev/null || \
  iptables -I DOCKER 1 -d ${IP}/32 ! -i docker0 -o docker0 -p tcp -m tcp --dport 80  -j ACCEPT
iptables -C DOCKER -d ${IP}/32 ! -i docker0 -o docker0 -p tcp --dport 443 -j ACCEPT 2>/dev/null || \
  iptables -I DOCKER 1 -d ${IP}/32 ! -i docker0 -o docker0 -p tcp -m tcp --dport 443 -j ACCEPT
```

Saved snapshot: `/etc/iptables.rules.nairacloud-metys`  
Boot helper: `/etc/network/if-pre-up.d/nairacloud-metys-ports`

**Caveat:** recreating the instance container can change its bridge IP; re-apply DNAT or move to first-class multi-port publish (Phase B).

**Never add an unscoped `-A PREROUTING ... --dport <port> -j DNAT` (or an
unscoped `-A OUTPUT ... -j DNAT`) for these ports.** An unscoped PREROUTING DNAT
also matches the instance's *own outbound* traffic to those ports and redirects
it back into the container, so the instance silently loses outbound HTTP/HTTPS
(and Let's Encrypt ACME) on 80/443/3000/8000/3001 — while DNS, MongoDB and AMQP
still work, which makes it look intermittent. Scope every DNAT with
`! -i docker0` (external ingress) or `--dst-type LOCAL` (host→own-IP hairpin).
The canonical fixer is `backend/scripts/cluster-firewall-fix.sh`.

## DNS checklist

| Name | Expected A | Notes |
|------|------------|-------|
| `api.metysai.xyz` | `62.171.155.107` | Live |
| `watch.daemonstudio.xyz` | `62.171.155.107` | Still on `64.29.17.x` as of 2026-10-06; Caddy ACME fails until updated |

## Related docs

- Platform DinD / capSet: workspace `AGENTS.md`, `nairacloud/Backend/AGENTS.md`
- NairaCloud CS agent APIs for n8n: `docs/CS_AGENT.md`
