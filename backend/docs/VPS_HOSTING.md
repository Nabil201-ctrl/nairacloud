# 🚀 VPS Hosting Guide for Newcomers

> **New to VPS hosting?** Start with the [Quick Start](#quick-start-5-min-read) below, then follow each section in order. This guide assumes zero prior server experience.

---

## 📖 Quick Start (5-min read)

| Step      | What You'll Do                      | Time   |
| --------- | ----------------------------------- | ------ |
| 1         | Rent a VPS & point your domain      | 10 min |
| 2         | Connect via SSH & secure the server | 15 min |
| 3         | Install Docker & dependencies       | 10 min |
| 4         | Clone code & configure environment  | 10 min |
| 5         | Start the app with Docker           | 5 min  |
| 6         | Set up Nginx + HTTPS                | 15 min |
| 7         | Make it auto-start on reboot        | 5 min  |
| **Total** | **~1 hour first time**              |        |

**By the end:** Your API runs at `https://api.yourdomain.com` with HTTPS, auto-restarts on crash/reboot, and has backups.

---

## 🎯 What You Need Before Starting

### Required Accounts (create these first)

| Service                                                 | Purpose                                 | Free Tier?     |
| ------------------------------------------------------- | --------------------------------------- | -------------- |
| **VPS Provider** (DigitalOcean, Linode, Hetzner, Vultr) | Your server hardware                    | $4-6/mo        |
| **Domain Registrar** (Namecheap, Cloudflare, GoDaddy)   | Your domain name                        | ~$10/yr        |
| **MongoDB Atlas**                                       | Database (managed, free tier available) | ✅ Yes         |
| **Upstash Redis**                                       | Cache/queue (serverless, free tier)     | ✅ Yes         |
| **Paystack**                                            | Payments                          | Account needed |
| **Resend** (or SendGrid)                                | Transactional emails                    | ✅ Yes         |

### Local Tools (on YOUR computer)

- **Terminal**: Terminal (Mac/Linux) or PowerShell/WSL (Windows)
- **SSH Key**: Run `ssh-keygen -t ed25519` if you don't have one
- **Text Editor**: VS Code, nano, or vim

---

## 📋 Glossary (Terms You'll See)

| Term                      | Simple Meaning                                                      |
| ------------------------- | ------------------------------------------------------------------- |
| **VPS**                   | Virtual Private Server — a remote Linux computer you rent           |
| **SSH**                   | Secure Shell — how you remotely control the VPS                     |
| **Docker**                | Runs apps in isolated "containers" (like lightweight VMs)           |
| **Docker Compose**        | Starts multiple containers together with one command                |
| **Nginx**                 | Web server that handles HTTPS and forwards traffic to your app      |
| **Systemd**               | Linux service manager — keeps apps running after reboot             |
| **Environment Variables** | Configuration values (secrets, URLs) stored in `.env` file          |
| **Reverse Proxy**         | Nginx sits in front, handles SSL, forwards to your app on port 3000 |

---

## 1️⃣ Rent a VPS & Point Your Domain

### 1.1 Choose a VPS Provider

Recommended for beginners:

- **DigitalOcean** — Simple UI, good docs
- **Hetzner** — Best price/performance (EU)
- **Linode/Akamai** — Reliable, good support

**Minimum specs:** 2 vCPU, 4 GB RAM, 50 GB SSD, Ubuntu 24.04 LTS

### 1.2 Create the VPS

1. Log into your provider dashboard
2. Create "Droplet" / "Instance" / "Server"
3. Choose **Ubuntu 24.04 LTS**
4. **Add your SSH public key** (paste contents of `~/.ssh/id_ed25519.pub`)
5. Create — wait 60 seconds for provisioning

### 1.3 Point Your Domain

In your domain registrar (Cloudflare recommended):

```
Type: A Record
Name: @ (or api)
Value: YOUR_VPS_IP_ADDRESS
TTL: Auto / 300
```

Also add `www` CNAME pointing to `@` if needed.

> ✅ **Test:** `ping api.yourdomain.com` should show your VPS IP

---

## 2️⃣ Connect & Secure the Server

### 2.1 First Connection (as root)

```bash
ssh root@your-vps-ip
# First time: type "yes" to accept fingerprint
# You're now INSIDE the VPS as root
```

### 2.2 Update System

```bash
apt update && apt upgrade -y
# This installs security patches. Say "yes" to any prompts.
```

### 2.3 Create Your Admin User (DON'T stay as root!)

```bash
adduser nairacloud
# Enter a strong password (you'll use this for sudo)
# Press Enter through the other questions

usermod -aG sudo nairacloud
# Gives your user sudo (admin) powers
```

### 2.4 Copy Your SSH Key to the New User

```bash
# Run THIS on YOUR LOCAL MACHINE (not the VPS):
ssh-copy-id nairacloud@your-vps-ip
# Or manually:
# cat ~/.ssh/id_ed25519.pub | ssh root@your-vps-ip "mkdir -p /home/nairacloud/.ssh && cat >> /home/nairacloud/.ssh/authorized_keys && chown -R nairacloud:nairacloud /home/nairacloud/.ssh && chmod 700 /home/nairacloud/.ssh && chmod 600 /home/nairacloud/.ssh/authorized_keys"
```

### 2.5 Test New User Login

```bash
# Open a NEW terminal tab/window
ssh nairacloud@your-vps-ip
# Should log in WITHOUT password (using your key)
```

### 2.6 Harden SSH (Disable Password Login)

```bash
sudo nano /etc/ssh/sshd_config
```

Find and change these lines:

```
PermitRootLogin no
PasswordAuthentication no
PubkeyAuthentication yes
```

Save: `Ctrl+O`, `Enter`, Exit: `Ctrl+X`

```bash
sudo systemctl reload sshd
```

> ⚠️ **KEEP YOUR CURRENT ROOT SESSION OPEN** — test in a new tab first!

### 2.7 Enable Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
# Type 'y' when prompted
sudo ufw status
# Should show: Status: active
```

---

## 3️⃣ Install Docker & Tools

### 3.1 Install Docker (Official Script)

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
# Log out and back in, OR run 'newgrp docker' to apply group change
```

**Verify:**

```bash
docker run hello-world
# Should print "Hello from Docker!"
```

### 3.2 Install Docker Compose (v2 Plugin)

```bash
sudo apt install -y docker-compose-plugin
docker compose version
# Should show version like "v2.24.0"
```

### 3.3 Install Other Tools

```bash
sudo apt install -y git curl wget htop nginx certbot python3-certbot-nginx
```

---

## 4️⃣ Deploy the Application

### 4.1 Create Project Directory

```bash
cd /opt
sudo mkdir nairacloud
sudo chown $USER:$USER nairacloud
cd nairacloud
```

### 4.2 Clone the Repository

```bash
git clone https://github.com/your-org/nairacloud.git .
# If private repo: use SSH URL or GitHub CLI (gh auth login)
```

### 4.3 Configure Environment Variables

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

**⚠️ IMPORTANT: You MUST change these values (generate secrets!)**

```env
# === DATABASE ===
# Get from MongoDB Atlas: Clusters → Connect → Drivers → Connection String
DATABASE_URL=mongodb+srv://username:password@cluster.mongodb.net/nairacloud

# === REDIS ===
# Get from Upstash Console: Redis → REST API
UPSTASH_REDIS_REST_URL=https://your-db.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-token-here

# === AUTH SECRETS ===
# Generate with: openssl rand -base64 32
JWT_SECRET=your-32-char-base64-secret-here
JWT_REFRESH_SECRET=another-32-char-base64-secret-here

# === COOKIES (Production) ===
COOKIE_SECURE=true
COOKIE_SAMESITE=none
COOKIE_DOMAIN=yourdomain.com

# === CORS ===
CORS_ORIGINS=https://yourdomain.com,https://www.yourdomain.com

# === PAYSTACK (Live Keys) ===
PAYSTACK_SECRET_KEY=sk_live_xxx
PAYSTACK_PUBLIC_KEY=pk_live_xxx
PAYSTACK_WEBHOOK_SECRET=whsec_xxx

# === EMAIL ===
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_xxx
EMAIL_FROM=noreply@yourdomain.com

# === SENTRY (Optional) ===
SENTRY_DSN=https://xxx@sentry.io/xxx

# === NODE AGENT ===
AGENT_HMAC_SECRET=generate-with-openssl-rand-base64-32
CONTROL_PLANE_URL=https://api.yourdomain.com

# === SITE DNS AUTOMATION (optional; disables cleanly when blank) ===
VERCEL_API_TOKEN=
VERCEL_TEAM_ID=
PLATFORM_DNS_ZONE=nairacloud.xyz

# === APP ===
PORT=3000
NODE_ENV=production
```

> 💡 **Generate secrets:** Run `openssl rand -base64 32` in your terminal for each secret.

Save: `Ctrl+O`, `Enter`, Exit: `Ctrl+X`

### 4.4 Build & Start the App

```bash
cd backend
docker compose --profile app up -d --build
# First build takes 3-5 minutes (downloads images, compiles)
```

### 4.5 Verify It's Running

```bash
docker compose ps
# Should show: api, worker, ws — all "Up"

docker compose logs -f api
# Press Ctrl+C to exit logs
# Look for: "Server running on port 3000"
```

> ✅ **Test locally:** `curl http://localhost:3000/health` should return JSON

---

## 5️⃣ Set Up Nginx + HTTPS

### 5.1 Create Nginx Config

```bash
sudo nano /etc/nginx/sites-available/nairacloud
```

Paste this (replace `api.yourdomain.com`):

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;

    # Main API
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 86400;
    }

    # WebSocket (for real-time features)
    location /ws {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Save & exit.

### 5.2 Enable & Test

```bash
sudo ln -s /etc/nginx/sites-available/nairacloud /etc/nginx/sites-enabled/
sudo nginx -t
# Should say: "syntax is ok" and "test is successful"
sudo systemctl reload nginx
```

### 5.3 Get HTTPS Certificate (Let's Encrypt)

```bash
sudo certbot --nginx -d api.yourdomain.com
# Enter email for expiry notices
# Agree to terms
# Choose "2" to redirect HTTP → HTTPS
```

**Verify auto-renewal:**

```bash
sudo certbot renew --dry-run
# Should say "Congratulations, all renewals succeeded"
```

> ✅ **Test:** Visit `https://api.yourdomain.com/health` in browser — should show JSON with green lock 🔒

---

## 6️⃣ Auto-Start on Reboot (Systemd)

### 6.1 Create Service File

```bash
sudo nano /etc/systemd/system/nairacloud-api.service
```

Paste:

```ini
[Unit]
Description=NairaCloud API
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/nairacloud/backend
ExecStart=/usr/bin/docker compose --profile app up -d
ExecStop=/usr/bin/docker compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
```

Save & exit.

### 6.2 Enable & Start

```bash
sudo systemctl daemon-reload
sudo systemctl enable nairacloud-api
sudo systemctl start nairacloud-api
sudo systemctl status nairacloud-api
# Should show: Active: active (exited)
```

> ✅ **Test reboot:** `sudo reboot` — wait 2 min, then `curl https://api.yourdomain.com/health`

---

## 7️⃣ (Optional) Deploy Node Agent on Worker VPS

> Only needed if you run **worker nodes** (separate VPS for containers).

### 7.1 Build Agent Binary (on your LOCAL machine or build server)

```bash
cd /opt/nairacloud/apps/node-agent
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -o nairacloud-node-agent .
sha256sum nairacloud-node-agent
# Copy the binary to worker VPS: scp nairacloud-node-agent nairacloud@worker-vps:/opt/nairacloud/apps/node-agent/
```

### 7.2 Create Agent Service (on WORKER VPS)

```bash
sudo nano /etc/systemd/system/nairacloud-agent.service
```

Paste (update values):

```ini
[Unit]
Description=NairaCloud Node Agent
After=network.target docker.service
Requires=docker.service

[Service]
Type=simple
User=nairacloud
WorkingDirectory=/opt/nairacloud
Environment=CONTROL_PLANE_URL=https://api.yourdomain.com
Environment=AGENT_HMAC_SECRET=your-hmac-secret-from-api-env
Environment=NODE_NAME=NODE-01
Environment=NODE_PROVIDER=interserver
ExecStart=/opt/nairacloud/apps/node-agent/nairacloud-node-agent
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable nairacloud-agent
sudo systemctl start nairacloud-agent
sudo systemctl status nairacloud-agent
```

---

## 8️⃣ Monitoring & Logs

### 8.1 View Logs

```bash
# App logs
docker compose -f /opt/nairacloud/backend/docker-compose.yml logs -f api

# Systemd logs
journalctl -u nairacloud-api -f
journalctl -u nairacloud-agent -f
```

### 8.2 Enable Observability Stack (Grafana/Prometheus/Loki)

```bash
cd /opt/nairacloud/backend
docker compose --profile obs up -d
```

Access in browser (replace with your VPS IP):

- **Grafana:** `http://your-vps-ip:3101` (admin / admin)
- **Prometheus:** `http://your-vps-ip:9090`
- **Loki:** `http://your-vps-ip:3100`

> ⚠️ **Secure these!** Add to Nginx or restrict via firewall to your IP only.

### 8.3 Log Rotation (Prevents Disk Full)

```bash
sudo nano /etc/logrotate.d/nairacloud
```

Paste:

```
/opt/nairacloud/backend/logs/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 nairacloud nairacloud
    sharedscripts
    postrotate
        docker compose -f /opt/nairacloud/backend/docker-compose.yml restart api worker ws
    endscript
}
```

---

## 9️⃣ Backup Strategy

### 9.1 Automated Backup Script

```bash
cat > /opt/nairacloud/backup.sh << 'EOF'
#!/bin/bash
DATE=$(date +%F)
BACKUP_DIR="/opt/nairacloud/backups"
mkdir -p $BACKUP_DIR

# MongoDB (requires mongodump installed or use Atlas backup)
# mongodump --uri="$DATABASE_URL" --archive=$BACKUP_DIR/mongo-$DATE.archive

# Redis data
docker run --rm -v nairacloud_redis-data:/data -v $BACKUP_DIR:/backup alpine tar czf /backup/redis-$DATE.tar.gz -C /data .

# Keep last 7 days
find $BACKUP_DIR -type f -mtime +7 -delete
EOF

chmod +x /opt/nairacloud/backup.sh
```

### 9.2 Schedule Daily at 2 AM

```bash
crontab -e
# Add this line at bottom:
0 2 * * * /opt/nairacloud/backup.sh >> /var/log/nairacloud-backup.log 2>&1
```

> 💡 **Pro tip:** Use MongoDB Atlas automated backups (free tier includes 2-day retention). For production, enable continuous backup.

---

## 🔟 Maintenance & Updates

### Update Application

```bash
cd /opt/nairacloud
git pull
cd backend
docker compose --profile app up -d --build
# Zero-downtime if you have multiple replicas; otherwise brief restart
```

### Rollback If Something Breaks

```bash
cd /opt/nairacloud
git log --oneline -10
git checkout <previous-commit-hash>
cd backend
docker compose --profile app up -d --build
```

### Check Health

```bash
curl -s https://api.yourdomain.com/health | jq
# Install jq: sudo apt install jq
```

### Renew SSL (Auto via certbot timer, but manual:)

```bash
sudo certbot renew
```

---

## 🛡️ Security Checklist (Do These!)

- [ ] SSH key-only login (no passwords)
- [ ] Non-root user with sudo
- [ ] UFW firewall: only 22, 80, 443 open
- [ ] Fail2ban: `sudo apt install fail2ban` (bans brute-force IPs)
- [ ] Regular updates: `sudo apt update && sudo apt upgrade` (weekly)
- [ ] Database: MongoDB Atlas IP whitelist = your VPS IP only
- [ ] Secrets: Rotate JWT keys quarterly
- [ ] Rate limiting: Add to Nginx (see below)

### Add Rate Limiting to Nginx

```bash
sudo nano /etc/nginx/sites-available/nairacloud
# Add inside server block, before location /:
limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
# Add inside location /:
limit_req zone=api burst=20 nodelay;
sudo nginx -t && sudo systemctl reload nginx
```

---

## 🆘 Troubleshooting

### "Connection Refused" / Can't Reach API

```bash
# 1. Is Docker running?
docker compose -f /opt/nairacloud/backend/docker-compose.yml ps

# 2. Check logs
docker compose -f /opt/nairacloud/backend/docker-compose.yml logs api

# 3. Is Nginx running?
sudo systemctl status nginx

# 4. Firewall?
sudo ufw status
```

### "502 Bad Gateway"

```bash
# App not running or wrong port
docker compose -f /opt/nairacloud/backend/docker-compose.yml logs api
# Check Nginx proxy_pass port matches Docker port (3000)
```

### WebSocket Not Working

```bash
# Check Nginx config has /ws location with Upgrade headers
# Test: curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" https://api.yourdomain.com/ws
```

### MongoDB Connection Failed

- Check Atlas Network Access → IP Whitelist includes your VPS IP
- Verify `DATABASE_URL` in `.env` (no extra spaces, correct password)

### Redis TLS Errors

- Use Upstash REST API (not raw Redis protocol)
- Verify `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`

### Agent Won't Connect

```bash
# On worker node:
journalctl -u nairacloud-agent -f
# Check: CONTROL_PLANE_URL, AGENT_HMAC_SECRET match API .env
# Check firewall allows outbound HTTPS from worker to API
```

---

## 📦 Scaling When You Grow

| Need              | Solution                                              |
| ----------------- | ----------------------------------------------------- |
| More CPU/RAM      | Resize VPS (vertical)                                 |
| More containers   | Add worker VPS + node agent                           |
| Database load     | MongoDB Atlas: upgrade cluster, enable sharding       |
| Redis load        | Upstash auto-scales (pay per request)                 |
| High availability | Multiple API VPS + Load Balancer (Cloudflare/AWS ALB) |

---

## 💰 Cost Optimization Tips

- **Worker nodes:** Use spot/preemptible instances (70% cheaper)
- **Database:** Atlas M0 free tier → M10 when needed
- **Redis:** Upstash free tier → pay per request
- **Monitoring:** Disable observability stack if not needed
- **Backups:** Store in cheap object storage (Wasabi, Backblaze B2)

---

## 📋 Quick Reference Card

```bash
# Deploy latest code
cd /opt/nairacloud && git pull && cd backend && docker compose --profile app up -d --build

# View all logs
docker compose -f /opt/nairacloud/backend/docker-compose.yml logs -f

# Run backup now
/opt/nairacloud/backup.sh

# Check health
curl -s https://api.yourdomain.com/health | jq

# Restart everything
sudo systemctl restart nairacloud-api

# Check disk space
df -h
docker system df

# View systemd status
systemctl status nairacloud-api nairacloud-agent
```

---

## 🙋 Where to Get Help

| Issue         | Where to Look                                |
| ------------- | -------------------------------------------- |
| App errors    | `docker compose logs api` / Sentry dashboard |
| Server issues | `journalctl -u nairacloud-api -f`            |
| Database      | MongoDB Atlas monitoring                     |
| Redis         | Upstash console                              |
| SSL           | `sudo certbot certificates`                  |
| Community     | GitHub Issues / Discord                      |

---

> **First time deploying?** Expect 2-3 attempts. Each failure teaches you something. The second deploy takes 15 minutes. You've got this! 🎉

---

_Last Updated: 2026-09-28_
_Version: 2.0 (Newcomer-friendly rewrite)_
