# Caddy Reverse Proxy Guide

> **TL;DR** — Every compute node runs one Caddy edge on `:80`/`:443` and routes
> by Host header. Each instance can expose **multiple sites** (label + origin port).
> Customers do **not** need Caddy for HTTPS. Run Caddy inside an instance only for
> path-based routing behind a single origin.

---

## Node edge (compute hosts)

The node agent owns `/etc/caddy/Caddyfile`. It renders **one Caddy site block per
HTTP route** (not merely per instance). Each route maps Hosts →
`containerIP:originPort`. An instance may have several routes (max 10).

Onboarding installs and starts the edge in idle mode; no manual step is needed:

```bash
# On the node (as root), from the nairacloud checkout or /opt/nairacloud/scripts:
./scripts/node-edge-caddy.sh --install-only     # install + start idle edge
./scripts/node-edge-caddy.sh 172.17.0.3:80      # explicit default upstream
./scripts/node-edge-caddy.sh api.example.com 172.17.0.2:3000
                                                 # operator-managed named site
```

Critical rules:

1. **One Host, one upstream.** With one instance the node IP and unknown hosts
   reach it. With two or more, the node IP and unknown Hosts return 404 so no
   tenant can see a neighbour's site.
2. **The node IP certificate is a Let's Encrypt short-lived IP certificate**
   (Caddy >= 2.11, TLS-ALPN-01). HTTP-01 for Caddy itself is disabled so
   `/.well-known/acme-challenge/` is forwarded to the instance (for an in-guest
   cert-manager/acme.sh).
3. **Custom hostnames get on-demand TLS** only after their DNS A/AAAA points at
   this node and, in multi-tenant mode, the name is mapped to an instance.
4. **Platform Hosts (Phase 1):** `{hostname}.nairacloud.xyz` for the default
   `web` site; `{label}-{hostname}.nairacloud.xyz` for other labels. **sslip.io
   alias (IP-first):** `<node-ip>.{hostname}.sslip.io` or
   `<node-ip>.{label}-{hostname}.sslip.io`.
   sslip.io reads the first four numeric labels, so the IP must come first.
5. **Customer PublishPort allocations start at 23000.** Do not DNAT `:80`/`:443`
   to a container; the edge owns those ports. Operator-managed hostnames belong
   in `/etc/caddy/sites/*.caddy`.
6. **Duplicate Hosts are dropped, not rendered.** Caddy rejects the whole
   Caddyfile on a duplicate site address, which would take every site on the node
   offline. The agent keeps the first claim and logs the rest.
7. **Verify from the host and from outside** with the site's Host name:

```bash
curl -sS -H 'Host: <hostname>.nairacloud.xyz' http://<node-ip>/
curl -sS -H 'Host: api-<hostname>.nairacloud.xyz' http://<node-ip>/
curl -sS https://<ip>.<hostname>.sslip.io/   # sslip alias (LE cert)
curl -sSI http://<node-ip>/                      # 404 — unknown Host
```

### Why the edge is per node

A single Caddy on `:80`/`:443` can serve hundreds of Hosts. Each instance gets a
unique Host set, so adding a second tenant does not require a second IP, a second
port, or a second TLS terminator. The edge is also the isolation boundary: unknown
Hosts never fall through to a neighbour.

---

## Do customers need Caddy?

**No, not for public HTTPS.** The node edge terminates TLS and proxies plain HTTP to
each site's origin port. Prefer **multiple platform sites** (different labels/ports)
over an in-guest proxy. Run Caddy inside the instance only for **path-based routing**
behind one origin.

If you run Caddy in the guest:

- Bind it to a high port such as `:8080`, not `:80`/`:443`.
- Set that port as the site origin in **Networking → Sites** (or add a labeled site).
- Do not configure ACME/TLS in the guest; the edge already has a certificate.
- Do not map `80:80` or `443:443` in Docker Compose.

---

## In-instance Caddy quick start

```bash
docker run -d \
  --name caddy \
  --restart unless-stopped \
  -p 8080:8080 \
  -v /root/Caddyfile:/etc/caddy/Caddyfile:ro \
  -v caddy_data:/data \
  caddy:2
```

```text
:8080 {
    encode gzip
    reverse_proxy app:3000
}
```

In **Networking → Sites**, set the site origin (e.g. `web`) to `8080`, or add a new label.

### Static files

```text
:8080 {
    root * /srv
    encode gzip
    try_files {path} /index.html
    file_server
}
```

### API + frontend on one origin

```text
:8080 {
    encode gzip
    handle /api/* {
        reverse_proxy backend:3000
    }
    handle {
        reverse_proxy frontend:3000
    }
}
```

### WebSocket

```text
:8080 {
    reverse_proxy ws:8080
}
```

No special `Connection` header rewrite is needed through the node edge; Caddy
handles the upgrade end to end.

### Load balancing

```text
:8080 {
    reverse_proxy {
        to backend1:3000 backend2:3000
        health_uri /health
        health_interval 5s
    }
}
```

This load-balances **within one instance**. There is no cross-node load balancer;
a site lives on one node.

---

## TLS and certificates

- Public certificates are issued and renewed by the **node edge**.
- The node IP uses Caddy's short-lived IP certificate.
- Custom domains use on-demand TLS after DNS points at the node.
- Do not run certbot, ACME clients, or a second TLS terminator in the guest for the
  platform URL.
- If you need your own TLS inside the instance, expose it through a **published TCP
  port** and terminate TLS yourself; the website edge only speaks plain HTTP to the
  origin.

---

## Inspecting the edge (operators)

```bash
systemctl status caddy
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
journalctl -u caddy -n 100 --no-pager
curl -sS -H 'Host: <hostname>.nairacloud.xyz' http://127.0.0.1/
```

The generated file is `/etc/caddy/Caddyfile`. It is overwritten by the agent; put
operator-managed sites in `/etc/caddy/sites/*.caddy` instead.

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| `404 no site on this host` | Use the instance's exact Host. The bare node IP returns 404 in multi-tenant mode. |
| `502 Bad Gateway` | The origin port is wrong, nothing is listening, or the app binds `127.0.0.1`. |
| Caddy rejects the config | Check for a duplicate site address or invalid hostname; the agent validates before reload. |
| Custom domain TLS fails | DNS does not point at this node, or a proxy (Cloudflare orange cloud) is intercepting the challenge. |
| Reload appears to do nothing | The agent records the applied config hash; a failed reload is retried on the next heal. Check `journalctl -u caddy`. |
| Port 80 conflict | Another process owns `:80`. The edge must own it; move the other service. |
| WebSocket disconnects | Test the origin directly, then check any in-guest proxy for upgrade-header handling. |

---

## Security notes

- The edge never sends an unknown Host to a tenant.
- Duplicate Host claims are dropped before rendering.
- `on_demand_tls` only issues for names that resolve to the node (and, in
  multi-tenant mode, belong to a mapped instance).
- Keep `/etc/caddy/sites/*.caddy` operator-only; customer input must not be able to
  inject arbitrary Caddyfile directives.
- Never 308-redirect `/.well-known/acme-challenge/*`; it blocks HTTP-01 for any
  in-guest ACME client.
