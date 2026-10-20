#!/bin/bash
# NairaCloud compute-node edge (Caddy) — ACME-safe defaults
#
# Use on Docker compute nodes when you want host-level TLS termination for
# hostnames whose DNS A/AAAA points at THIS node. Do NOT add domains that
# resolve elsewhere (e.g. Vercel) — ACME will fail and break TLS for those
# names on this host.
#
# Defaults leave an empty site list so :80/:443 stay free for customer DNAT
# port mapping until you add real hostnames.
#
# Usage (as root on the node):
#   ./scripts/node-edge-caddy.sh
#   ./scripts/node-edge-caddy.sh api.example.com 172.17.0.2:3000
#
set -euo pipefail

[ "$EUID" -eq 0 ] || { echo "must run as root"; exit 1; }

log() { echo "[node-edge-caddy] $*"; }

DOMAIN="${1:-}"
UPSTREAM="${2:-}"

if ! command -v caddy >/dev/null 2>&1; then
  log "Installing Caddy..."
  apt-get update -qq
  apt-get install -y -qq debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
    | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
    > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq caddy
fi

mkdir -p /etc/caddy /etc/caddy/sites /etc/caddy/certs

# Self-signed default cert so IP / empty / unknown SNI complete a handshake
# instead of tlsv1 alert internal error. Named sites still use Let's Encrypt.
NODE_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
NODE_IP="${NODE_IP:-127.0.0.1}"
if [ ! -f /etc/caddy/certs/node.crt ] || [ ! -f /etc/caddy/certs/node.key ]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -days 825 -nodes \
    -keyout /etc/caddy/certs/node.key -out /etc/caddy/certs/node.crt \
    -subj "/CN=${NODE_IP}" \
    -addext "subjectAltName=IP:${NODE_IP},DNS:localhost,DNS:nairacloud.local"
  chown -R caddy:caddy /etc/caddy/certs 2>/dev/null || true
  chmod 640 /etc/caddy/certs/node.key
  chmod 644 /etc/caddy/certs/node.crt
  log "Wrote self-signed default cert for ${NODE_IP}"
fi

# Global options: never 308 ACME challenges into a TLS dead-end.
# default_sni / fallback_sni present the node cert for IP and unknown hosts.
# Site blocks live in /etc/caddy/sites/*.caddy so onboarding / ops can drop
# files without rewriting the whole Caddyfile.
cat > /etc/caddy/Caddyfile <<EOF
# NairaCloud node edge
# - auto_https disable_redirects: HTTP→HTTPS is explicit per site so
#   /.well-known/acme-challenge is never redirected before issuance.
# - Only add hostnames whose DNS points at THIS node.
# - default/fallback SNI → self-signed node cert (handshake OK on bare IP).
{
	auto_https disable_redirects
	default_sni ${NODE_IP}
	fallback_sni ${NODE_IP}
}

# Catch-all HTTP: serve ACME challenges; everything else 200 probe (audit).
:80 {
	@acme path /.well-known/acme-challenge/*
	handle @acme {
		respond "nairacloud-acme" 200
	}
	handle {
		respond "NairaCloud node" 200
	}
}

${NODE_IP}, localhost, nairacloud.local {
	tls /etc/caddy/certs/node.crt /etc/caddy/certs/node.key
	respond "NairaCloud node HTTPS OK" 200
}

import sites/*.caddy
EOF

if [ -n "$DOMAIN" ] && [ -n "$UPSTREAM" ]; then
  # Basic sanity: refuse obvious IPs-as-domains for LE
  case "$DOMAIN" in
    *[a-zA-Z]*) ;;
    *)
      echo "refusing bare IP as site name: $DOMAIN (Let's Encrypt needs a hostname)" >&2
      exit 1
      ;;
  esac
  cat > "/etc/caddy/sites/${DOMAIN}.caddy" <<EOF
http://${DOMAIN} {
	@acme path /.well-known/acme-challenge/*
	handle @acme {
		# Caddy's internal ACME solver intercepts real tokens; this is a fallback.
		respond "ok" 200
	}
	handle {
		redir https://{host}{uri} 308
	}
}

${DOMAIN} {
	reverse_proxy ${UPSTREAM}
}
EOF
  log "Wrote /etc/caddy/sites/${DOMAIN}.caddy → ${UPSTREAM}"
fi

caddy fmt --overwrite /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl enable caddy
systemctl reload caddy 2>/dev/null || systemctl restart caddy
log "Caddy active=$(systemctl is-active caddy) — add sites under /etc/caddy/sites/"
log "Verify ACME path: curl -sI http://127.0.0.1/.well-known/acme-challenge/test"
