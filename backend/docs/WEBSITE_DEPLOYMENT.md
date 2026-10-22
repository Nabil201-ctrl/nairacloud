# Deploying a Static Website / SPA on NairaCloud

> **TL;DR** — Provision an instance, serve your files on a port inside it (for example
> `8080`), set that port on a **site** in Networking, and open the HTTPS URL. One
> instance can host several sites (different labels/ports). No DNS record,
> certificate, or published port is needed for the platform name. Total: **~5 minutes**.

---

## How hosting works

Every compute node runs one Caddy edge on `:80`/`:443`. The edge routes by the HTTP
`Host` header. **One node hosts many instances**, and **one instance can host up to
10 sites** (each `{label, originPort}`).

| Access | Address |
| --- | --- |
| Website | `https://{hostname}.nairacloud.xyz` for the default `web` site; `https://{label}-{hostname}.nairacloud.xyz` for other labels |
| sslip alias | `https://<node-ip>.{hostname}.sslip.io` for `web`; `https://<node-ip>.{label}-{hostname}.sslip.io` otherwise (IP-first) |
| Custom domain | `https://your-domain.com` after an A record + attach to a site |
| SSH | `ssh -p <sshPort> root@<node-ip>` |
| Raw TCP | `tcp://<node-ip>:<hostPort>` via **Publish a TCP port** |

The sslip.io name is **IP-first**: sslip.io reads the first four numeric labels as
the address, so `62.171.155.107.my-site.sslip.io` resolves to `62.171.155.107`.

The edge owns `:80`/`:443`. Do **not** publish those ports to the instance and do not
run your own TLS proxy for the platform URL. The edge terminates TLS and proxies
plain HTTP to each site's origin port. Unknown Hosts return `No site configured`.

---

## Prerequisites

| What | How to get it |
| --- | --- |
| NairaCloud account | Sign up at `https://www.nairacloud.xyz`. |
| SSH key | `ssh-keygen -t ed25519`, then upload the public key in the dashboard. |
| Static files | Built output (`dist/`, `build/`, `public/`, or a plain HTML folder). |

A `minimal` instance is enough for static files. Use a `docker` capability profile
if you want to serve the site from a container.

---

## Step 1 — Provision an Instance

### Via dashboard

1. Go to **Instances → Create**.
2. Pick a plan and OS.
3. Set a hostname, for example `my-website`.
4. Select your SSH key and create the instance.

### Via API

```bash
curl -X POST https://api.nairacloud.xyz/v1/instances \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer nc_live_..." \
  -d '{
    "planId": "plan_starter",
    "hostname": "my-website",
    "image": "ubuntu-24.04",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Poll for readiness:

```bash
INSTANCE_ID="<instance-id>"
while :; do
  status=$(curl -s -H "Authorization: Bearer nc_live_..." \
    "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/payment-status" \
    | jq -r '.instanceStatus')
  echo "$status"; [ "$status" = "RUNNING" ] && break || sleep 5
done
```

The instance detail response includes publicized `routes[]` (and legacy
`websiteUrl` / `webOriginPort` for the default `web` site):

```bash
curl -s -H "Authorization: Bearer nc_live_..." \
  "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID" \
  | jq '{hostname, websiteUrl, webOriginPort, routes, sshPort, node: .node.ip}'
```

---

## Step 2 — Serve the Files on a Port

SSH in with the command shown in the dashboard, then put the files in `/root/site`.

```bash
ssh -p <sshPort> root@<node-ip>
mkdir -p /root/site
```

From your laptop:

```bash
scp -P <sshPort> -r ./dist/* root@<node-ip>:/root/site/
```

Serve them on port `8080`. The listener must bind `0.0.0.0` (not `127.0.0.1`),
because the edge connects from the node network to the instance container.

### Option A — nginx in Docker (recommended)

```bash
docker run -d \
  --name site \
  --restart unless-stopped \
  -p 8080:80 \
  -v /root/site:/usr/share/nginx/html:ro \
  nginx:alpine
```

### Option B — plain Python (quick test only)

```bash
cd /root/site
python3 -m http.server 8080 --bind 0.0.0.0
```

### Option C — SPA fallback with Caddy in Docker

A single-page app needs unknown paths to return `index.html`.

```bash
cat > /root/Caddyfile <<'EOF'
:8080 {
    root * /srv
    encode gzip
    try_files {path} /index.html
    file_server
}
EOF

docker run -d \
  --name site \
  --restart unless-stopped \
  -p 8080:8080 \
  -v /root/site:/srv:ro \
  -v /root/Caddyfile:/etc/caddy/Caddyfile:ro \
  caddy:2
```

Caddy here is only an in-instance file server. It does **not** terminate public TLS.

---

## Step 3 — Set the Origin Port and Open the URL

In the dashboard:

1. Open the instance → **Networking → Sites**.
2. On the `web` site, set **Origin port** to `8080` and **Save origin**.
3. Copy the **HTTPS URL**: `https://<hostname>.nairacloud.xyz` (or the sslip alias).

Or via the API:

```bash
# Default web site
curl -X PATCH "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/web-origin" \
  -H "Authorization: Bearer nc_live_..." \
  -H "Content-Type: application/json" \
  -d '{"originPort":8080}'

# Or add another site (e.g. api on :3000)
curl -X POST "https://api.nairacloud.xyz/v1/instances/$INSTANCE_ID/routes" \
  -H "Authorization: Bearer nc_live_..." \
  -H "Content-Type: application/json" \
  -d '{"label":"api","originPort":3000}'
```

Verify from anywhere:

```bash
curl -sI https://<hostname>.nairacloud.xyz
curl -s https://<hostname>.nairacloud.xyz | head -1
# If the NairaCloud address is not resolving yet, use the sslip alias from the API.
```

The first request may take a few seconds while the edge obtains a certificate.

---

## Step 4 — Optional: Use Your Own Domain

1. Copy the node's public IPv4 from the instance's **Networking** tab.
2. At your registrar, create an **A record** pointing at that IP:

   | Record | Name | Value |
   | --- | --- | --- |
   | A | `@` | `<node-ip>` |
   | A | `www` | `<node-ip>` |

3. In the dashboard, attach the hostname under **Custom domain** in the same tab.
4. The platform checks DNS and issues HTTPS automatically.

If your DNS provider offers a proxy (for example Cloudflare's orange cloud), keep the
record **DNS-only** until the certificate is issued. A TLS-terminating proxy can
interfere with the platform's certificate challenge.

You can attach multiple custom domains; pick which **site** (`routeLabel`) receives
each name. Platform suffixes (`.sslip.io`, `.nairacloud.xyz`) are
reserved and cannot be attached.

---

## Routing model

```
Internet
  │  Host: my-site.nairacloud.xyz     →  172.17.0.5:80
  │  Host: api-my-site.nairacloud.xyz     →  172.17.0.5:3000
  ▼
Node edge (Caddy, :80/:443)  ── Host match ──►  containerIP:originPort
  │
  └─ unknown Host / bare node IP ──► 404 "No site configured"
```

- Unknown Hosts always return **404**. This prevents one tenant from receiving
  another's traffic.
- Each site has its own Host set (`{hostname}.nairacloud.xyz` for `web` or
  `{label}-{hostname}.nairacloud.xyz`, sslip alias, and custom domains on that route).
- The edge drops duplicate Host claims rather than letting Caddy reject the whole
  config, so one bad claim cannot take the node offline.

---

## Capability profile

| CapSet | When to use |
| --- | --- |
| `minimal` | Static files, nginx, or a single static binary. Maximum isolation. |
| `docker` | Docker Compose, container images, build tooling. |
| `full` | Dedicated plans only (KVM, GPU, privileged workloads). |

---

## Timing summary

| Step | Duration |
| --- | --- |
| Instance provisioning | ~30 s |
| SSH + file copy | ~1 min |
| Origin port + edge route | ~5 s |
| First TLS certificate | a few seconds |
| **Total** | **~5 min** |

A custom domain adds DNS propagation time (typically 5–45 minutes) before the
certificate can be issued.

---

## Troubleshooting

| Symptom | Check |
| --- | --- |
| **404 "no site on this host"** | Use the exact HTTPS URL from the dashboard. The bare node IP returns 404 when the node hosts more than one site. |
| **502 Bad Gateway** | Nothing is listening on the origin port, the app is bound to `127.0.0.1`, or the port is wrong. Test `curl http://127.0.0.1:<port>` inside the instance. |
| **403 Forbidden** | Your app or its own firewall is rejecting the request. The platform edge does not add authentication. |
| **Certificate not ready** | Wait a few seconds and reload. For a custom domain, confirm DNS includes the node IP and is DNS-only. |
| **Custom domain will not attach** | DNS has not propagated, the name belongs to another instance, or it is a reserved platform name. |
| **Works on the node but not outside** | Confirm UFW/firewall on the node allows 80/443 (onboarding opens them). |

---

## Security notes

- **Read-only rootfs** on `minimal` — keep site files under a writable volume or
  `/var/lib/docker` if the plan enforces read-only root.
- **TLS is terminated by the platform edge**, not by the guest.
- **Egress restrictions** apply — SMTP, cloud metadata, the control plane, and
  inter-instance traffic are blocked.
- **DNS A record** must point at the node's public IPv4.
- **Do not publish 80/443** to the instance; the edge owns those ports.
- **Do not treat the sslip.io URL as a secret** — it is public by design.

---

## Payment verification

```bash
curl -s -H "Authorization: Bearer nc_live_..." \
  https://api.nairacloud.xyz/v1/instances/<id>/payment-status
```
