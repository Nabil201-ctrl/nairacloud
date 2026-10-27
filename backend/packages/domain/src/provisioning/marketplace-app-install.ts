import { Logger } from '@nestjs/common';
import { ALLOWED_APP_IMAGES } from '@nairacloud/common';
import { AppModel } from '@nairacloud/mongoose';

const log = new Logger('MarketplaceAppInstall');

/** Self-contained apps we can install without nested DinD (shared nodes clamp docker caps). */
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
 */
export async function installMarketplaceAppInGuest(opts: {
  exec: (script: string) => Promise<void>;
  image: string;
}): Promise<number | null> {
  const spec = BINARY_APPS[opts.image];
  if (!spec) {
    log.warn(`no binary installer for marketplace image=${opts.image}; guest left as VPS`);
    return null;
  }
  // Prefer catalog defaultPort when present.
  const app = await AppModel.findOne({ slug: opts.image }).lean();
  const port = (app as { defaultPort?: number } | null)?.defaultPort || spec.port;
  await opts.exec(spec.install);
  log.log(`installed marketplace app image=${opts.image} port=${port}`);
  return port;
}
