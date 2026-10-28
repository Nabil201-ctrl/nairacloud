import { Logger } from '@nestjs/common';
import { ALLOWED_APP_IMAGES } from '@nairacloud/common';
import { AppModel } from '@nairacloud/mongoose';

const log = new Logger('MarketplaceAppInstall');

/** Self-contained apps we can install on the guest. Install scripts run on
 * the host node (docker(1) is available there; the guest container has no
 * Docker socket mounted). */
const BINARY_APPS: Record<
  string,
  { port: number; install: string }
> = {
  gitea: {
    port: 3000,
    install: `
set -e
id git >/dev/null 2>&1 || useradd -m -s /bin/bash git
curl -fsSL -o /usr/local/bin/gitea https://dl.gitea.com/gitea/1.22.6/gitea-1.22.6-linux-amd64
chmod +x /usr/local/bin/gitea
mkdir -p /var/lib/gitea /etc/gitea
chown -R git:git /var/lib/gitea /etc/gitea
pkill -f '/usr/local/bin/gitea web' 2>/dev/null || true
su -s /bin/sh git -c 'nohup env GITEA_WORK_DIR=/var/lib/gitea /usr/local/bin/gitea web --port 3000 >/var/lib/gitea/gitea.log 2>&1 &'
sleep 2
ss -lntp | grep -q ':3000' || (tail -20 /var/lib/gitea/gitea.log; exit 1)
`,
  },
  n8n: {
    port: 5678,
    install: `
set -e
docker rm -f n8n 2>/dev/null || true
docker run -d --name n8n --restart unless-stopped -p 5678:5678 --env-file /etc/nairacloud/.env n8nio/n8n:latest
sleep 3
ss -lntp | grep -q ':5678' || (docker logs n8n 2>&1 | tail -20; exit 1)
`,
  },
  chatwoot: {
    port: 3000,
    install: `
set -e
docker rm -f chatwoot 2>/dev/null || true
docker run -d --name chatwoot --restart unless-stopped -p 3000:3000 --env-file /etc/nairacloud/.env chatwoot/chatwoot:latest
sleep 5
ss -lntp | grep -q ':3000' || (docker logs chatwoot 2>&1 | tail -20; exit 1)
`,
  },
  wordpress: {
    port: 80,
    install: `
set -e
docker rm -f wordpress 2>/dev/null || true
docker run -d --name wordpress --restart unless-stopped -p 80:80 --env-file /etc/nairacloud/.env wordpress:latest
sleep 5
ss -lntp | grep -q ':80 ' || (docker logs wordpress 2>&1 | tail -20; exit 1)
`,
  },
  nextcloud: {
    port: 80,
    install: `
set -e
docker rm -f nextcloud 2>/dev/null || true
docker run -d --name nextcloud --restart unless-stopped -p 80:80 --env-file /etc/nairacloud/.env nextcloud:apache
sleep 8
ss -lntp | grep -q ':80 ' || (docker logs nextcloud 2>&1 | tail -20; exit 1)
`,
  },
  mattermost: {
    port: 8065,
    install: `
set -e
docker rm -f mattermost 2>/dev/null || true
docker run -d --name mattermost --restart unless-stopped -p 8065:8065 --env-file /etc/nairacloud/.env mattermost/mattermost-team-edition:latest
sleep 5
ss -lntp | grep -q ':8065' || (docker logs mattermost 2>&1 | tail -20; exit 1)
`,
  },
  jenkins: {
    port: 8080,
    install: `
set -e
docker rm -f jenkins 2>/dev/null || true
docker run -d --name jenkins --restart unless-stopped -p 8080:8080 --env-file /etc/nairacloud/.env jenkins/jenkins:lts
sleep 8
ss -lntp | grep -q ':8080' || (docker logs jenkins 2>&1 | tail -20; exit 1)
`,
  },
  plane: {
    port: 8080,
    install: `
set -e
docker rm -f plane 2>/dev/null || true
docker run -d --name plane --restart unless-stopped -p 8080:80 --env-file /etc/nairacloud/.env makeplane/plane:latest
sleep 8
ss -lntp | grep -q ':8080' || (docker logs plane 2>&1 | tail -20; exit 1)
`,
  },
  appwrite: {
    port: 80,
    install: `
set -e
docker rm -f appwrite 2>/dev/null || true
docker run -d --name appwrite --restart unless-stopped -p 80:80 --env-file /etc/nairacloud/.env appwrite/appwrite:latest
sleep 8
ss -lntp | grep -q ':80 ' || (docker logs appwrite 2>&1 | tail -20; exit 1)
`,
  },
  supabase: {
    port: 80,
    install: `
set -e
docker rm -f supabase 2>/dev/null || true
docker run -d --name supabase --restart unless-stopped -p 80:80 --env-file /etc/nairacloud/.env supabase/supabase:latest
sleep 8
ss -lntp | grep -q ':80 ' || (docker logs supabase 2>&1 | tail -20; exit 1)
`,
  },
  rakazo: {
    port: 5173,
    install: `
set -e
docker rm -f rakazo 2>/dev/null || true
docker run -d --name rakazo --restart unless-stopped -p 5173:5173 --env-file /etc/nairacloud/.env ghcr.io/elie222/rakazo/app:edge
sleep 8
ss -lntp | grep -q ':5173' || (docker logs rakazo 2>&1 | tail -20; exit 1)
`,
  },
};

export function marketplaceAppPort(image: string): number | null {
  return BINARY_APPS[image]?.port ?? null;
}

export function isMarketplaceAppImage(image: string): boolean {
  return (ALLOWED_APP_IMAGES as readonly string[]).includes(image);
}

/**
 * Install a marketplace app inside a running bootstrap guest via docker exec.
 * Returns the HTTP origin port when install succeeds.
 *
 * The install script runs on the host node (docker(1) is available there;
 * the guest container has no Docker socket mounted), so Docker-in-Docker
 * capability is not required regardless of the instance's capSet.
 */
export async function installMarketplaceAppInGuest(opts: {
  exec: (script: string) => Promise<void>;
  image: string;
  envFile?: string;
}): Promise<number | null> {
  const spec = BINARY_APPS[opts.image];
  if (!spec) {
    log.warn(`no binary installer for marketplace image=${opts.image}; guest left as VPS`);
    return null;
  }
  const app = await AppModel.findOne({ slug: opts.image }).lean();
  const port = (app as { defaultPort?: number } | null)?.defaultPort || spec.port;
  const envFile = opts.envFile || '/opt/nairacloud/instances/unknown.env';
  const script = spec.install.replace(/\/etc\/nairacloud\/\.env/g, envFile);
  await opts.exec(script);
  log.log(`installed marketplace app image=${opts.image} port=${port}`);
  return port;
}
