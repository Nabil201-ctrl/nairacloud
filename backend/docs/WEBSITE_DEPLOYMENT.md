# Deploying a Website (Static/SPA) on NairaCloud

> **TL;DR** — Provision an instance (~30 s), SSH in, serve static files via Caddy (~5 min). Total: **~10 minutes**.

---

## Overview

A **website** is the simplest deployment: static HTML/CSS/JS files (or a single-page app) served over HTTP/HTTPS. Caddy serves the files and handles TLS automatically.

This is different from a **web app** (which has a backend API) — see [Web App Deployment](WEB_APP.md) for that.

---

## Prerequisites

| What              | Notes                                                        |
| ----------------- | ----------------------------------------------------------- |
| NairaCloud account| Sign up at `https://api.nairacloud.com`.                     |
| Domain name       | Register a domain (e.g., `your-site.com`).                  |
| Built site files  | `index.html`, CSS, JS — output from Next.js, Vite, Hugo, etc.|
| SSH key           | Upload to the dashboard before provisioning.                |

---

## Step 1 — Provision an Instance (30 seconds)

### Dashboard

1. Go to **Instances → Create**.
2. Choose any plan (FREE is fine for a static site).
3. Hostname: `my-site`.
4. OS: Ubuntu 24.04.
5. Select your SSH key.
6. Click **Create** → wait for **RUNNING**.

### API

```bash
curl -X POST https://api.nairacloud.com/v1/instances \
  -H "Content-Type: application/json" \
  -b "access-cookie=..." \
  -d '{
    "planId": "plan_free",
    "hostname": "my-site",
    "image": "ubuntu-24.04",
    "imageType": "os",
    "authMethod": "ssh-key",
    "sshKeyId": "key_abc123"
  }'
```

Note the `ip` and `sshPort` from the instance response.

---

## Step 2 — SSH Into Your Instance

```bash
ssh -p <sshPort> root@<ip>
# Example:
ssh -p 22045 root@62.171.155.107
```

---

## Step 3 — Upload Your Site

### Option A — SCP (simplest)

From your local machine:

```bash
# Replace with your SSH port and IP
scp -P 22045 -r ./dist/* root@62.171.155.107:/root/site/
```

### Option B — Git clone

If your site is in a Git repo:

```bash
ssh -p 22045 root@62.171.155.107
apt update && apt install -y git
git clone https://github.com/yourname/your-site.git /root/site
```

### Option C — Build inside the instance

```bash
ssh -p <port> root@<ip>
apt update && apt install -y nodejs npm
git clone https://github.com/yourname/your-site.git
cd your-site
npm install
npm run build
# Output goes to ./dist or ./out
```

---

## Step 4 — Serve with Caddy (HTTP + Auto-HTTPS)

### Install Caddy

```bash
# Inside the instance:
apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLO https://dl.cloudsmith.io/n/caddy/stable/gpg.key
curl -1sLO https://dl.cloudsmith.io/n/caddy/stable/debian.deb.txt
apt install -y caddy
```

Or just use Docker:

```bash
docker run -d \
  --name caddy \
  --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -v /root/site:/usr/share/caddy \
  -v /root/Caddyfile:/etc/caddy/Caddyfile \
  -v caddy_data:/data \
  caddy:2
```

### Caddyfile

```
your-domain.com {
    file_server
    encode gzip
    redir https://your-domain.com{uri} 308
}
```

Save as `/root/Caddyfile`.

---

## Step 5 — Point DNS

At your DNS provider, create an **A record**:

| Type | Name | Value     |
| ---- | ---- | --------- |
| A    | @    | `<your-ip>` |
| A    | www  | `<your-ip>` |

### Verify

```bash
# Wait for DNS, then check:
curl -s https://your-domain.com | head -5
curl -sI https://your-domain.com  # should show HTTP/2 200 + TLS cert
```

---

## For SPAs (React, Vue, Svelte, Next.js)

If your site is a single-page app, add fallback routing so deep links work:

**Caddyfile (SPA):**

```
your-domain.com {
    file_server
    try_files {path} /index.html
}
```

Or with Docker:

```bash
docker run -d \
  --name caddy \
  --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -v /root/site:/usr/share/caddy \
  -v /root/Caddyfile:/etc/caddy/Caddyfile \
  -v caddy_data:/data \
  caddy:2
```

---

## Timing Summary

| Step            | Duration  |
| --------------- | --------- |
| Provision       | ~30 seconds |
| SSH + upload    | ~2 minutes  |
| Caddy + DNS     | ~3 minutes  |
| DNS propagation | ~5–45 min   |
| **Total**       | **~10 min** |

---

## Troubleshooting

| Problem            | Solution                                    |
| ------------------ | ------------------------------------------- |
| 404 on deep link  | Add `try_files {path} /index.html` to Caddyfile. |
| No HTTPS          | Wait for DNS to resolve, then restart Caddy. |
| Files not loading | Check volume mount path: `-v /root/site:/usr/share/caddy`. |
| "Forbidden"       | Ensure `index.html` exists in the site root. |

---

## Security Notes

- Caddy auto-renews Let's Encrypt certificates (every 60 days).
- Port 25 (SMTP) egress is blocked at the network level.
- Cloud metadata (`169.254.169.254`) is blocked — safe from SSRF-based IAM theft.
- Serve only static files — no server-side code execution unless you explicitly add it.
