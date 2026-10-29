# PLATFORM DESIGN SPECIFICATION

## NairaCloud Platform Design

Networking, UX and security specification for the instance hosting platform

| | |
|---|---|
| **Prepared for** | NairaCloud founders and engineering |
| **Author** | Product design + network architecture + security review |
| **Version** | 1.0 — 21 October 2026 |
| **Evidence base** | Six live audit rounds against node 62.171.155.107 (single instance, Contabo eu-central), plus four working sessions with the backend engineer |
| **Status** | Decision-ready. Every section ends with what to build, why, and how we verify it |

### What this document is

A decision-ready specification, not a wish list. Every section states what to build, in what order, how we know it worked, and what it costs. It is written from the point of view of three people at once: a product designer (flows and copy), a network architect (ingress, port strategy, isolation) and a security engineer (abuse, attack surface, legal exposure). Everything here is grounded in the live audit of our own node, not in generic best practice.

### Read this first

If you read only three things: section 1.3 (the launch gate — six items, none of them architectural), section 4 (what the Networking tab should look like) and section 9.1 (the P0 backlog with acceptance tests). Everything else is context, and the context is what lets you defend the decisions to your co-founder, to a customer, and to yourself in six months.

### Contents

1. Executive summary — where the platform stands after six audit rounds, the five decisions this document makes, and the P0 launch gate.
2. Threat model and security baseline — who attacks us, where the trust boundaries are, what the node exposes today, and the five non-negotiable controls.
3. Customer scenarios to configuration surface — how eight real customer workloads (static site, API, websockets, game server, database, worker) map onto one simple configuration model.
4. The Networking tab — screen specification — the full screen design: sections, cards, states, wizard, copy, limits, and every error message a customer can hit.
5. Customer flows — five end-to-end journeys with the target time-to-first-URL, plus the teardown and revocation paths.
6. Port exposure and the nmap problem — what an attacker sees, why hiding ports is the wrong goal, and the five strategies that shrink the surface while keeping the product useful.
7. Legal and compliance playbook — Nigeria-first: NDPA, CBN payments, content policy, copyright, CSAM, law enforcement, records, and the launch gate checklist.
8. Additional recommendations — Watchbot, per-instance IPv6, one-click app templates, idle reaping, quotas, a CLI and Terraform provider, and developer-experience work that sells the platform.
9. Prioritised roadmap — P0/P1/P2 with effort estimates, owners, acceptance tests, and the cost of skipping each item.
10. Appendices — target nmap output, Caddy edge configuration reference, data model, abuse runbook, severity matrix, edge test plan, and glossary.

---

## SECTION 1 — Executive summary

NairaCloud is a container-hosting product sold to developers, mostly in Nigeria and West Africa, on free and low-cost plans. The promise is simple: sign up, get a server, put your app on it, get a real HTTPS URL. Everything in this document serves that promise without creating a platform that gets abused, blacklisted or sued.

### 1.1 Where we actually are

Six audit rounds against the live node produced a clear picture. The good news is that the two decisions we made early — one shared edge (Caddy) that terminates TLS and routes by hostname, and a site-per-label model — are exactly the right architecture, and the isolation work is genuinely solid. The bad news is that the platform is not yet consistently usable, and three cheap fixes are still outstanding.

**Table 1 — Platform state, verified by live testing after round 6 on 21 October 2026**

| Area | State | Verdict |
|---|---|---|
| Site routing | Edge routes host to instance origin; per-site Let's Encrypt certs; HTTP/2; correct X-Forwarded-For / Proto / Host passthrough | Working |
| Tenant isolation | Unknown hosts return 404; unregistered labels get no certificate; no cert is ever minted for a host we do not own | Working — strongest part |
| HTTPS trust | Real LE certificates, 90-day, auto-renewed, verify=0 on public endpoints | Working |
| Platform domain | Each routed site gets its own A record pointing at its hosting node; the `*.nairacloud.xyz` wildcard stays on Vercel for marketing subdomains such as `docs` and `www` | Working — automated |
| Sites provisioning | Only registered labels are served; unregistered ones return an empty 200 instead of a clean 404 | Incomplete |
| Instance resources | cgroup `memory.swap.max` is 0, so a 512MB instance is OOM-killed the moment it crosses its limit despite 2GB of host swap | Broken — one cgroup line |
| Credentials | Root password is written back into `/run/nairacloud/credentials.conf` on rebuild | Regression |
| Control plane | 8443 API is uniformly 401 on every path and every auth format — no route enumeration leaks | Working — keep it this way |
| Host surface | 22 (host SSH), 80, 443, 8443, plus one high SSH port per instance | Needs work |
| Panel truthfulness | Panel showed a stale SSH port and OS image after a rebuild; health checks report process state, never dial the published port | Needs work |

### 1.2 The five decisions this document makes

**Table 2 — The five decisions, in priority order**

| # | Decision | Recommendation | Effort | Why it is the right call |
|---|---|---|---|---|
| D1 | How customers expose HTTP services | One ingress pair (80/443) on the node. Every app is a "site" with a label and an origin port. The default `web` site uses `<instance>.nairacloud.xyz`; other labels use `<label>-<instance>.nairacloud.xyz` | 3–4 days | Zero host ports consumed per app, automatic trusted TLS, deterministic tenant isolation, and one surface to secure instead of fifty |
| D2 | How customers expose raw TCP (games, databases, MQTT) | A published-port model with a per-instance quota (3 on free, 10 on paid) plus mandatory authentication guidance, and a shared multiplexed port as the Phase 2 upgrade | 2 days now / 1 week later | Raw TCP cannot ride the HTTP edge, so we must expose it — but we can bound how much of it, and raise the cost of abuse |
| D3 | How much of the node is public | Only 80 and 443 are public HTTP surfaces. Host SSH moves to key-only plus source restriction; the 8443 control API moves off the public edge entirely (private network or mTLS + allowlist) | 2–3 days | Every public port is a scanner target and a legal liability. Reducing the node to two public HTTP ports plus one managed TCP surface is the single biggest risk reduction available |
| D4 | What the customer sees in the Networking tab | Three primary cards — Sites, Domains, TCP ports — each with a one-field add form, live status, and copyable output. Everything else is collapsed into "Advanced" | 4–6 days | The tab is the product surface for hosting. It must be legible in under a minute to someone who has never heard of an origin port |
| D5 | How we keep the platform legally survivable | Published acceptable-use policy, abuse@ contact with response SLAs, evidence retention rules, a takedown runbook, and Nigeria-aware content rules — all published before the first paying customer | 3–4 days + legal review | Hosting providers carry notice-and-takedown duties and, in some jurisdictions, liability for what they host. Paperwork is cheaper than a takedown dispute |

### 1.3 The launch gate

Before the first paying customer, six things must be true. None of them require new architecture; all of them require someone to finish them.

1. Every site hostname resolves to its hosting node. Site hostnames get explicit A records automatically; the wildcard stays on Vercel for marketing subdomains.
2. Every instance can actually use its swap allowance, so a 512MB plan is not a death sentence. (One cgroup value.)
3. The root password is not written to the instance filesystem, and instance SSH is key-only by default with password login available as an explicit opt-in.
4. The Networking tab exists in the shape described in section 4, and the flow from signup to public URL takes under five minutes.
5. Acceptable-use policy, privacy policy, abuse contact and takedown runbook are published and reachable.
6. The edge enforces per-tenant limits — request rate, body size, connection count, bandwidth — so one noisy tenant cannot degrade the node for the rest.

### How to read this document

Sections 2 and 6 are the security spine — read them together. Sections 3 and 4 turn that spine into a product surface. Section 7 is the part nobody wants to write and everybody needs. Section 8 is where we get ambitious. Section 9 tells engineering what to do on Monday. Everything is written to be handed to a co-founder and read in twenty minutes.

---

## SECTION 2 — Threat model and security baseline

A hosting platform has a different threat profile from a SaaS application. We do not control the code on our instances, we do share one IP across tenants, and we terminate TLS for a population of strangers. The model below assumes all of that.

### 2.1 Who is attacking, and what do they want

**Table 3 — Adversaries, what they want, and the control that actually stops each one**

| Actor | Wants | Our exposure | Primary control |
|---|---|---|---|
| Opportunistic scanner | Known CVEs on any reachable port | Runs nmap, masscan, Shodan queries; public ports 22, 80, 443, 8443, instance SSH, published TCP ports | Minimal surface (D3), prompt patching, no default panels on the edge |
| Malicious tenant | Use the platform to spam, phish, host malware, mine crypto, or proxy attacks | A trusted-looking URL under our domain that serves their content; reputation damage to our shared IP; full root inside their own instance, cheap to spin up | Shared IP reputation, outbound abuse, abuse of the brand; per-tenant quotas, egress policy, abuse@ workflow, suspension ability, logging |
| DNS / certificate abuser | Control of their own DNS | Certificates issued for hosts we do not own would be the disaster | Certificates only for registered sites — already implemented and verified |
| Spammer / phisher at scale | Runs mail and bulk HTTP through their instance | Deliverability of every other tenant's mail | Egress policy, rate limits, per-tenant reputation scoring, fast suspension |
| Crypto miner | Free CPU, quietly | Instance root; cost and noisy-neighbour impact on the node | CPU quota, suspend-on-idle, abuse detection |
| Legal adversary | Content takedown, data requests, evidence | Legal process, not technical; what we log, how fast we respond, whether we can produce evidence | Defined SLAs, evidence retention, runbook (section 7 and appendix D) |
| Insider / compromised engineer | Credentials, customer data, backdoor | Host and control-plane access; everything | Least privilege, MFA on the control plane, audit log, no shared credentials, peer review on edge config changes |

### 2.2 Trust boundaries

**Figure 1 — Trust boundaries. Everything crossing a boundary is authenticated, rate-limited or logged.**

```text
INTERNET
   |
   |  (1) TCP to published ports: 80, 443, [one managed TCP surface]
   |      instance SSH high ports, control API 8443
   v
+------------------------------------------------------+
| EDGE (Caddy)          [trust boundary 1 - untrusted] |
|   TLS termination, per-site certs, Host routing      |
|   rate limits, body caps, header sanitation          |
+------------------------------------------------------+
   |
   |  (2) HTTP to a container IP, tenant-controlled
   v
+------------------------------------------------------+
| CONTAINER        [trust boundary 2 - tenant hostile] |
|   customer code, their processes, their traffic      |
+------------------------------------------------------+
   |
   |  (3) metadata, metrics, admin API
   v
+------------------------------------------------------+
| CONTROL PLANE       [trust boundary 3 - privileged]  |
|   instance lifecycle, sites, domains, ports, abuse   |
+------------------------------------------------------+
   |
   |  (4) cloud/host provider, DNS, payment processor
   v
EXTERNAL SUPPLIERS
```

**Rules that follow from the boundaries**

- **Boundary 1 (edge):** assume every byte is hostile. Validate Host, cap bodies, cap rates, strip hop-by-hop headers, never let a tenant set response headers that impersonate another tenant.
- **Boundary 2 (container):** assume the tenant is running malware. No shared kernel namespace, no host socket, no docker socket, no host network, read-only `/proc/sys`, dropped `CAP_NET_RAW` — all of which we already do, and should keep verifying automatically.
- **Boundary 3 (control plane):** the only place that can change routing. It must be off the public edge, every mutation audited, and every instance able to act only on itself.
- **Boundary 4 (suppliers):** we inherit their availability and their legal obligations. Keep the supplier list, the DPAs and the breach-notice terms current.

### 2.3 What the node exposes today

This is the real output from our own Kali box against 62.171.155.107, not a sketch. Four public ports on the top thousand, plus per-instance ports above that range.

**Figure 2 — Current public surface, as scanned by `nmap -sV -sC`**

```text
PORT      STATE  SERVICE   PRODUCT
22/tcp    open   ssh       OpenSSH 9.6p1 Ubuntu   <- host SSH, password auth offered
80/tcp    open   http      Caddy                   <- edge, HTTP
443/tcp   open   ssl/http  Caddy                   <- edge, TLS
8443/tcp  open   http      Golang net/http         <- control API, 401 everywhere
22004/tcp open   ssh       OpenSSH (instance)      <- one per instance, password auth
48271/tcp open   ?         customer raw TCP        <- customer-chosen (if published)
```

**Table 4 — Public surface, and the verdict on each port**

| Port | Owner | Should be public? | Action |
|---|---|---|---|
| 22 | Host SSH | No — not to the internet | Key-only, no password, source-IP allowlist or bastion. If the host must be reachable, use a VPN or a jump host. This is a full-host compromise waiting to be found |
| 80 | Edge | Yes | HTTP redirect to HTTPS plus ACME challenge handling; never tenant content over plain HTTP |
| 443 | Edge | Yes | The only public application surface. Everything TLS rides here |
| 8443 | Control API | No — not to the internet | Move to the private network or a VPN. If it must stay public: mTLS or signed tokens, per-route scopes, IP allowlist for staff, and rate limiting |
| 2200x | Instance SSH | Per customer, ideally not | Keep for now but move to key-only by default; Phase 2 — offer SSH over the edge on a subdomain so the node shows one SSH port instead of fifty |
| published | Customer TCP | Yes, by design, but bounded | Quota per instance, warning copy, and a shared-multiplexer upgrade path (section 6) |

### 2.4 The five non-negotiables

1. **TLS is terminated at the edge, never inside a container.** Certificates exist only for registered sites. No on-demand issuance for arbitrary hostnames. This is already true — protect it in code and test it in CI, because it is the control that stops our IP being used for phishing.
2. **One hostname maps to exactly one instance.** Unknown hostnames get a clean 404, never another tenant's site, never an empty 200, never a redirect loop.
3. **Every tenant is a quota, not a customer.** Request rate, body size, connection count, CPU, memory, outbound bandwidth and disk all have ceilings, and exceeding them degrades that tenant only.
4. **No credential material on the instance filesystem.** Passwords and tokens live in the control plane, are shown once, and are never written where tenant code can read them.
5. **Every privileged action is logged and reversible.** Who published a port, who attached a domain, who suspended an instance, who served a legal request — all attributable and auditable.

---

## SECTION 3 — Customer scenarios to configuration surface

The whole product collapses to one question per workload: is it HTTP, is it raw TCP, or does it need no ingress at all. Everything else is copy and defaults.

**Table 5 — Every workload, the one configuration it needs, and what the customer gets**

| Customer workload | Runs | Configuration it needs, and what the customer sees | TLS | Notes |
|---|---|---|---|---|
| Static site / HTML | nginx or a static server on `:80` | Add site, label `web`, origin 80 → `https://<instance>.nairacloud.xyz` | Automatic | Default origin. Should be pre-created when the instance is provisioned |
| Single-page app (React/Vue) | vite build + node server on `:3000` | Add site, label `app`, origin 3000 → `https://app-<instance>.nairacloud.xyz` | Automatic | Make sure the dev server binds `0.0.0.0`, not `127.0.0.1` — we will say this in the UI |
| Backend API (FastAPI/Express) | API server on `:8000` | Add site, label `api`, origin 8000 → `https://api-<instance>.nairacloud.xyz` | Automatic | Clients can call it directly; recommend they send `X-Forwarded-Proto` and read it |
| WebSocket / realtime | ws server on `:3001` | Add site, label `ws`, origin 3001 → `wss://ws-<instance>.nairacloud.xyz` | Automatic | Edge must pass Upgrade headers — verify in CI with a real handshake test |
| SSR app (Next/Nuxt) | node server on `:3000` with its own routing | Add site, label `web`, origin 3000 → `https://<label>-<instance>.nairacloud.xyz` | Automatic | Prefer one site per app over path routing inside the guest |
| Cron / worker / bot | anything, no listener | Nothing to configure | n/a | Needs no ingress at all |
| Database (Postgres/MySQL) | postgres on `:5432` | Publish TCP port, or keep private → `IP:15xxx`, or not reachable at all | None (raw TCP) | Default to private. Show a warning that published DB ports are unencrypted unless the client uses TLS; offer a private-network option later |
| Game server / MQTT | listener on `:25565` | Publish TCP port → `IP:25xxx` | None, or TLS with a self-managed cert | Warn about amplification attacks and confirm the customer accepts the exposure |
| Email sending | postfix on `:25` | Not supported on shared IPs | n/a | Shared IP reputation makes customer mail delivery untenable. Refuse politely, explain, point at a transactional provider |

### 3.1 The decision rule, in one line

> If it speaks HTTP, it is a site. If it speaks TCP, it is a published port. If it speaks to nobody, it needs no configuration at all.

A customer should never have to read the documentation to make this decision. The Networking tab should present exactly two primary actions — "Add a site" and "Publish a port" — and the labels should carry the plain-English hint.

### 3.2 Why one site per app beats path routing

The docs already hint at this and it is right. Path routing inside a guest (for example `/api` to one container, everything else to another) looks economical but it leaks into every customer's application design: their frontend has to know about the platform's path layout, their cookies and assets collide across apps, and they cannot issue a certificate for a path, only for a host.

- **One site per app means one certificate per app.** Each hostname gets its own trusted cert, so a customer running five apps gets five clean URLs.
- **It keeps customer code unaware of the platform.** The edge rewrites the Host to the origin's expectation, or passes it through consistently — the customer never writes platform-specific routing.
- **It scales to the free tier without a shared-hosting smell.** Nobody has to share a hostname with a stranger, which is what makes shared hosting untenable at scale.
- **It gives the platform a per-site health signal.** We can show which of a customer's five apps is down, not just that port 3000 is closed.

---

## SECTION 4 — The Networking tab — screen specification

This is the screen that decides whether customers believe they are on a real platform. It has to be fast to understand, honest about status, and impossible to misconfigure.

### 4.1 Information architecture

**Figure 3 — Networking tab structure. Three primary actions, two informational cards, one advanced section that stays hidden until needed.**

```text
Instance -> Networking
|
+-- [Sites]      HTTP endpoints on the shared edge (default: one 'web' site on :80)
+-- [Domains]    custom hostnames attached to your sites
+-- [TCP ports]  raw TCP for databases, game servers, MQTT
+-- [Public IP]  the address customers point DNS at (+ your IPv6)
+-- [Firewall]   advanced: inbound rules, egress policy          [Phase 2]
+-- [Status]     health of every endpoint, certificate expiry, quota usage
```

### 4.2 Section A — Sites (the primary surface)

**Table 6 — Site card anatomy**

| Element | Design | Copy / behaviour |
|---|---|---|
| Card per site | Label chip, public URL, origin port, status pill, certificate pill, actions menu | Label is chosen by the customer and appears in the hostname |
| Label chip | Small coloured tag, e.g. `web` in blue, `api` in green | Click to rename; renaming changes the public URL and warns that existing links break |
| Public URL | Monospace, one click to copy, QR button | Show the exact URL, never a shortened or proxied form. The customer will paste it into a README |
| Origin port | Small monospace number with a lock icon if non-standard | `Port 80` is the default; anything else shows "advanced" — not scolding, just informational |
| Status pill | Live check from the platform side, not from the container | Serving / Starting / Unreachable / Paused. Must be a real HTTP probe, not "process exists" |
| Certificate pill | Issuer, expiry, renewal state | "Valid — renews in 62 days" / "Issuing — usually under a minute" / "Failed — check DNS" |
| Add a site | Single row: label + origin port, one button | Label auto-suggests `web`, `api`, `app`. Port auto-suggests 80, 3000, 8080 |
| Empty state | Illustration + one action + one sentence | "No sites yet. Add one to get a public HTTPS URL." plus a one-line code sample showing a server on port 80 |
| Actions menu | Open, copy URL, view logs, rename, delete | Delete asks "what happens to traffic" and answers it: "requests to this hostname will return 404" |

**The add-site flow (one screen, one decision)**

1. Customer clicks **Add a site**. A small modal asks two things: label (pre-filled `web`) and origin port (pre-filled 80).
2. The modal shows a live preview of the URL that will be created: `https://<instance>.nairacloud.xyz`.
3. On save, the platform creates the route, provisions the certificate, and shows a progress state with a real status line: "Route created. Requesting certificate..." then "Live at https://...".
4. The site appears in the list with a Serving pill. Target: under 60 seconds, and usually 5.
5. If the origin is not actually listening, the status pill flips to Unreachable after 20 seconds and offers the two fixes that actually work: "Is your server bound to 0.0.0.0?" and "Is it listening on port 80?"

**The single most common customer error**

A customer binds their app to `127.0.0.1` and the platform says "your site is unreachable". Detect it: if the platform can reach the origin on the container IP but not via the hostname, show a specific message. If nothing is listening at all, say so plainly and show the port. This one message saves thousands of support hours.

### 4.3 Section B — Custom domains

The customer's own hostname is the moment the platform stops feeling like a demo. The flow must assume the customer does not know what an A record is, but does know their DNS provider.

**Table 7 — Custom domain flow, and what the customer sees at each step**

| Step | What the platform does | What the customer sees |
|---|---|---|
| 1. Add hostname | Validates the hostname format, checks it is not already attached to another instance, warns if it is a subdomain of a domain already on the platform | "Add the hostname you want, for example www.mysite.com" |
| 2. Choose the site | Binds the hostname to one site (one host maps to exactly one site) | A dropdown of their sites plus a one-line explanation of what that means |
| 3. DNS instructions | Detects the likely provider, generates the exact record, and includes a copy button and a "verify" button | An A record table: type, name, value, TTL — plus "we will check automatically" |
| 4. Automatic verification | Resolves the hostname, checks it points at this node's IP, then requests the certificate | A live checklist: DNS resolving / pointing here / certificate issued |
| 5. Certificate | Issues a 90-day certificate and auto-renews it | "Valid — renews automatically" with the issuer and expiry |

**Live checklist: DNS resolving / pointing here / certificate issued**

- **Provider-aware instructions.** Cloudflare, GoDaddy, Namecheap, Porkbun, Hostinger, DigitalOcean and a generic "any provider" fallback, each with the exact clicks.
- **Cloudflare proxy warning, in the right place.** If the customer enables the orange cloud, certificate issuance can fail. Say so at the moment they click "verify", not after three days of confusion.
- **One hostname, one site, forever.** A hostname already attached elsewhere must be rejected with a clear message — this is the isolation guarantee made visible.
- **Show the resolved IP.** A small "resolves to 62.171.155.107" line with a green tick gives customers confidence their DNS worked.

### 4.4 Section C — TCP ports (raw TCP for non-HTTP workloads)

Raw TCP cannot ride the HTTP edge, so it has to be published. The design goal is to make the customer's decision obvious and the platform's limits visible.

**Table 8 — Published TCP ports**

| Element | Design | Copy / behaviour |
|---|---|---|
| Publish a port form | Two fields: origin port and purpose (dropdown: database, game server, MQTT, other) | Prefer "purpose" over "protocol" — customers do not think in protocol numbers |
| Allocation | Platform assigns the public port, customer picks the origin port | "Public port 15xxx forwards to your port 5432". Never let the customer choose the public port — it invites collisions and lets them squat a well-known port |
| Quota display | Progress bar: "1 of 3 published ports used" | Free tier 3, paid tier 10. Show the number before they publish, not after |
| Exposure warning | Inline, factual, non-blocking on free tier | "Published ports are reachable from the internet. Anyone who finds this port can connect to your service — use authentication and encryption where your protocol supports it" |
| Per-port health | TCP probe from outside the node | Open / Filtered / Closed. Closed on the origin side, Open at the edge — the two states mean very different things to a customer |
| Release flow | Delete with a confirmation that names the consequence | "Releasing port 15xxx stops all traffic to your database. Nothing else changes." |

### 4.5 Section D — Public IP, Section E — Firewall, Section F — Status

- **Public IP card.** The IPv4 the node uses, plus a per-instance IPv6 if we implement it (section 8). With a copy button and a "what do I use this for" hint: "Point your domain's A record here". Also show the reverse DNS name if we publish one.
- **Firewall (Phase 2).** Inbound rules per instance (port ranges, source CIDR) and an egress policy (allow all / deny all / allow list). Most customers never open it, so it stays collapsed under Advanced. It is the single most-requested feature of every hosting platform once traffic grows.
- **Status card.** Five signals only: endpoint health per site, certificate expiry, CPU and memory against plan, disk usage, and quota usage for the current billing period. No dashboards of vanity metrics.

### 4.6 Limits and error copy

**Table 9 — Error catalogue. Every message says what happened and what to do next.**

| Situation | Message | Action offered |
|---|---|---|
| Site label already used | "`web` is already used on this instance. Try `api` or `docs`." | Focus the label field with a suggestion |
| Hostname attached to another instance | "`www.mysite.com` is already attached to another instance. Remove it there first, or contact support." | Link to the other instance if the customer owns it |
| Origin port not listening | "Nothing is listening on port 3000 inside your instance." | Show the `0.0.0.0` hint, and the exact command to test it locally |
| Certificate failed to issue | "We could not issue a certificate for this hostname. It resolves to 1.2.3.4, but it needs to point to 62.171.155.107." | Copy the correct value, re-check DNS, retry |
| Quota reached | "You have used all 3 published ports on the free plan." | Upgrade path, and release a port |
| Port already in use on the node | "That origin port is already in use by another site on this instance." | Pick a different origin |

---

## SECTION 5 — Customer flows

Five journeys. The metric that matters is time-to-first-public-URL, and the target is under five minutes from account creation.

### 5.1 Flow A — From signup to a public HTTPS URL

1. Sign up with email. No card for the free plan — the card is the thing we are trying to avoid.
2. Instance is created. The panel shows it as Provisioning, then Running, with a copyable SSH command already filled in.
3. Customer connects over SSH and deploys anything. The panel shows a one-line helper: "Your instance is ready. Run your app on port 80 and it will be live automatically."
4. Customer opens the Networking tab. One site already exists — `web` on port 80 — because we pre-create it at provisioning time. The card shows the URL.
5. The magic moment: the customer opens the URL and sees their own page, over HTTPS, on a trusted certificate, within seconds of deploying.
6. Optional, but powerful: the same page offers "Attach your own domain" in one click.

**Design rule: pre-create the web site.** Most customers will deploy to port 80. Creating that site automatically at provisioning time means the flow has no configuration step at all — the platform is already live before they open the tab. The tab is for the second app onward.

### 5.2 Flow B — Attaching a custom domain

1. Networking tab, Domains, Add hostname.
2. Type the hostname, pick the site that should receive it.
3. Copy the DNS record shown, paste it at the provider, come back.
4. The platform watches DNS and reports "resolving" then "pointing here" then "certificate issued".
5. The site card now shows the custom hostname as the primary URL. The platform hostname keeps working as a fallback and can be left in place.
6. Renewal is automatic and invisible, which is the point.

### 5.3 Flow C — Publishing a raw TCP port

1. Networking tab, TCP ports, Publish a port.
2. Choose the origin port and say what it is for.
3. The platform allocates a public port and shows the endpoint, with the exposure warning in plain language.
4. Health shows Open once the service is listening. If the customer forgets to start the service, the card says "port is published but nothing is listening on 5432 inside your instance".

### 5.4 Flow D — SSH access, and the security conversation

SSH is how customers administer the machine, and it is also our most attacked surface. The flow should teach key-based authentication by default without lecturing.

1. The panel shows the SSH command, ready to copy, plus a one-click "Add my SSH key" that accepts a public key pasted into a textarea and validates it before saving.
2. If the customer has no key yet, the panel shows the three-line `ssh-keygen` command to copy.
3. Password SSH is available but off by default, and turning it on is an explicit choice with a warning: "Password login is weaker than key login. It is on for your instance because you asked for it."
4. The instance can expose "SSH over the platform edge" as a Phase 2 option, so the node stops advertising one SSH port per customer.

### 5.5 Flow E — Teardown, revocation and offboarding

**Table 10 — Offboarding actions and their guarantees**

| Action | Effect | Must be safe to do |
|---|---|---|
| Delete a site | That hostname stops resolving to the customer; requests get a clean 404 | The customer must be warned that external links break, and given a 24-hour grace period |
| Detach a domain | The hostname is released; the certificate is revoked | Never delete the customer's DNS record for them — only release our side |
| Release a published port | The public port stops forwarding | Show what is affected before confirming |
| Delete the instance | Everything is destroyed, including data | Require an explicit typed confirmation, offer a 7-day grace period, and keep backups if the plan includes them |
| Suspend for abuse | The instance is powered off but retained for evidence | This is a legal-adjacent action: it needs a reason code, an audit entry, and a reversible path back (section 7) |

### 5.6 Time-to-value targets

**Table 11 — Product targets. These are metrics the panel should display to us, not to the customer.**

| Milestone | Target | Measured by |
|---|---|---|
| Account to running instance | < 60 seconds | Provisioning duration, p95 |
| Running instance to first public URL | < 5 minutes including deploy | Funnel: created → first successful HTTP 200 from the edge |
| Add a second site | < 30 seconds | Provisioning duration for site + certificate |
| Custom domain to live HTTPS | < 10 minutes, mostly customer DNS | Domain attach → certificate issued |
| Published port to Open | < 30 seconds | Allocation time |

---

## SECTION 6 — Port exposure and the nmap problem

The fear: a customer runs nmap against the platform, sees a wall of open ports, and concludes we are careless. The truth: published ports are inherently discoverable, and pretending otherwise is how teams end up with false comfort. The real question is how much of the node an attacker can see, and what happens when they get there.

### 6.1 The uncomfortable truth

- **Any port you publish is enumerable.** Shodan, Censys and opportunistic crawlers scan the whole IPv4 space within days. Port choice changes nothing except which scanner's default sweep finds you first.
- **Hiding is not security.** A non-standard port protects nothing against a determined attacker; it only reduces noise from untargeted mass scanning.
- **What actually matters is what the port does when found.** Authentication, encryption, rate limiting, minimal privileges and fast patching. The port number is cosmetic.
- **However, fewer public ports is still strictly better.** Each additional service is a separate code path to maintain, patch, monitor and explain in a legal request.

### 6.2 The target surface

**Table 12 — Where the public surface goes**

| Surface | Today | Target | How |
|---|---|---|---|
| HTTP / HTTPS | 80, 443 on the node | Same — 80, 443 on the node | Everything HTTP rides the edge. No change, this is already correct |
| Host SSH (22) | Public, password auth offered | Not public, or key-only with source restriction | Move to a bastion or VPN; disable password authentication on the host |
| Control API (8443) | Public, 401 everywhere | Private network, or mTLS + staff allowlist | Bind to a private interface reachable through the platform network or a VPN |
| Instance SSH | One high port per instance | Phase 2: one shared port; interim: key-only | SSH over the edge on a per-instance hostname, or an allowlist of customer source IPs |
| Customer TCP | Publish per customer, unbounded | 3 per free plan, 10 per paid, with quotas | Allocation table in the control plane; never let two tenants hold the same public port |

### 6.3 Strategy 1 — One ingress pair for everything HTTP

This is the core of the design and it is already built. Every site, every hostname, every certificate, and every tenant's web traffic enters through exactly two ports: 80 and 443. The customer's application never needs a public port of its own.

**Figure 4 — One ingress pair, many applications. The customer never publishes anything.**

```text
customer app (inside container)     customer app (inside container)
        :3000                                :8000
          |                                    |
          +----------------+-------------------+
                           |
                           v
            host edge (Caddy) :80 / :443
            routes by Host header + certificate
                           |
                           v
                  internet (one public IP)
```

- **A new customer adds zero public ports.** The node's exposure does not grow with the customer count for HTTP workloads, which is the growth that actually matters.
- **One place to enforce policy.** Rate limits, body caps, header sanitation, security headers, connection ceilings, and per-tenant fairness all live in one configurable layer instead of being re-implemented per tenant.
- **One place to audit.** Edge access logs give us a single, ordered record of who did what across the entire platform.

### 6.4 Strategy 2 — Raw TCP without one port per customer

Games, databases and MQTT cannot ride an HTTP edge, so something must be published. The naive model gives every customer their own public port, and the node's port list grows linearly with the customer base. Two upgrades keep that number flat.

#### 6.4.1 Immediate — quota the ports

- **Free plan: 3 published ports. Paid: 10.** Displayed before publishing, enforced by the control plane.
- **Public ports are allocated by the platform, never chosen by the customer** — no collisions, no squatting of 22, 25, 80, 443 or 3306, and no accidental exposure of a service the customer forgot about.
- **A published port is never silently forgotten:** it appears in the panel, in the status card, and in the account's monthly summary.

#### 6.4.2 Phase 2 — one shared TCP surface, demultiplexed

The pattern that hosting providers converge on is a single public port that accepts any protocol and routes it to the right tenant.

**Table 13 — Demultiplexing options for raw TCP**

| Approach | How it demultiplexes | Good for | Costs |
|---|---|---|---|
| SNI / ALPN routing (TLS) | The client sends the target hostname in the TLS handshake, before any application bytes | Anything that speaks TLS — Postgres with TLS, MQTT over TLS, game servers with TLS | Customers must configure TLS on their service, and the certificate they present must be valid for the routing hostname |
| Proxy protocol / handshake token | The client sends a small secret prefix (or PROXY header) that identifies the tenant | Plaintext TCP where we control the client configuration | Customer must change their client config; not usable by arbitrary software |
| Port range allocation | We publish a contiguous range per customer (for example 15xxx–15yyy) and map by port | Anything, including software we cannot reconfigure | The node still shows a range in scans; number of ranges grows with customers |

**Recommendation.** Ship the quota and the allocation table now (two days). Implement SNI-based demultiplexing for TLS-capable services in Phase 2, and keep the range-allocation fallback for everything else. Do not build a proxy-protocol scheme that requires customer client changes before you have customers asking for it.

### 6.5 Strategy 3 — SSH is the real target, not the web ports

If an attacker gets a shell on the host they own the platform, so host SSH deserves more attention than customer-facing web traffic. The current state — host SSH on 22 with password authentication offered — is the single most dangerous line item in this document.

1. **Disable password authentication on the host.** Key-only, with a break-glass account held in a password manager, not in a shared doc.
2. **Restrict source addresses for host SSH:** a fixed office IP, a VPN, or a bastion. If the node's administrators roam, use a bastion instead of opening 22 to the world.
3. **Instance SSH:** key-only by default, password as an explicit opt-in, and fail2ban-style lockout after repeated failures.
4. **Phase 2:** offer SSH through the edge on a per-instance hostname (SSH over WebSocket), so the node stops advertising one SSH port per customer. This is the same trick that lets hosted platforms keep their port lists short.
5. **Alert on the things that matter:** a successful host login, a new key added to `authorized_keys`, a change to the edge config, a new instance created, a bulk data transfer. Log the event, and page someone for the first four.

### 6.6 Strategy 4 — The control plane is not a public service

The 8443 API currently answers 401 on every path and every auth format we tried, which is the right shape, but it is still publicly reachable and that makes it a target for credential stuffing and parser bugs.

- **Bind the control API to a private interface,** or front it with a VPN. Staff reach it through the platform network, not the public internet.
- **If it must be public:** signed short-lived tokens scoped per route, mTLS for staff clients, an allowlist for office and CI ranges, and rate limiting with alerting on spikes.
- **Never put a route that mutates routing behind a long-lived bearer token.** Rotate, scope, expire.
- **Expose a read-only status endpoint if monitoring needs it, and nothing else.**

### 6.7 Strategy 5 — Edge hardening (where the leverage is)

**Table 14 — Edge controls, and the reason each one exists**

| Control | Setting | Why it matters |
|---|---|---|
| Request rate limit | Per tenant and per IP, e.g. 200 req/s sustained, burst 400 | Stops one tenant's script from consuming the node, and blunts credential stuffing |
| Body size cap | 16MB default, configurable down per site | Blocks trivial memory-exhaustion attacks; a customer uploading a 2GB file can raise it |
| Connection ceiling | e.g. 200 concurrent per tenant | Prevents a single tenant holding the edge's connection pool open |
| Slow-request protection | Read/write timeouts, header size cap, request rate per connection | Slowloris is the cheapest denial of service there is |
| Header sanitation | Strip hop-by-hop headers, force Host rewriting, drop internal headers | Prevents one tenant from spoofing another tenant's headers |
| Security headers | HSTS, X-Content-Type-Options, Referrer-Policy, frame options on the platform's own pages | Cheap, and it is what a security questionnaire asks about |
| Fairness | Weighted scheduling across tenants, bandwidth cap per tenant | One heavy customer must not degrade the others — this is the difference between a platform and a shared server |
| TLS policy | TLS 1.2 and 1.3 only, modern ciphers, OCSP stapling, no legacy renegotiation | Automated scanners report legacy support as a vulnerability |

### 6.8 What an attacker still sees, and why that is fine

Let us be honest about the end state. After all of this, a scan of the node shows two open HTTP ports, one or two managed TCP surfaces, and possibly a private control API. The attacker learns: this IP hosts something, and it is a Caddy edge. That tells them nothing they could not learn from a DNS lookup. What they cannot learn is which tenants exist, which hostnames are live, what software is running, or whether any credential is weak.

**Figure 5 — The target scan. Compare with the current output in figure 2 — the difference is the whole point of this section.**

```text
$ nmap -sV -p 1-10000 62.171.155.107

PORT      STATE   SERVICE  PRODUCT
80/tcp    open    http     Caddy          <- edge, redirects and ACME only
443/tcp   open    ssl/http Caddy          <- edge, TLS + per-site routing
2443/tcp  open    tcp      NairaCloud TCP <- one shared raw-TCP surface (Phase 2)
9999/tcp  closed  tcp      -              <- nothing else. no docker, no kubelet, no dashboards
```

- **No Docker API (2375/2376).** Never expose it. It is equivalent to root on the host.
- **No Kubernetes API (6443) or kubelet (10250).** If we ever run Kubernetes, these stay private.
- **No databases, no Redis, no Grafana, no admin panels.** If we run them for ourselves, they are private with VPN or IP allowlist access.
- **No metrics exporters (9100) or log shippers.** Same rule — monitoring belongs on a private path.

### 6.9 Scanning policy towards our own customers

We should also state, in the acceptable-use policy, what we do about customers who scan the node or each other. A hosting provider that allows scanning loses the ability to prove abuse.

- Scanning the platform's own shared IP is not permitted beyond ordinary service health checks.
- Scanning other tenants' published ports is prohibited without written authorisation.
- We do not scan customers' instances, and we do not offer vulnerability scanning as a product without explicit consent and a safe-harbour statement.
- If a customer reports a vulnerability in the platform, we want it. Publish a safe-harbour policy with a response SLA and a no-legal-action commitment for good-faith research.

---

## SECTION 7 — Legal and compliance playbook

This is the section that keeps the company out of trouble. It is deliberately practical: what the law requires, what we do about it, who owns it, and what it costs. It is not legal advice — it is a specification for the lawyer we should retain, and a checklist for ourselves in the meantime.

### 7.1 The obligations that apply to us

**Table 15 — Compliance obligations, condensed**

| Area | Why it applies to us | What we must do | Owner |
|---|---|---|---|
| Nigeria Data Protection Act 2023 (NDPA) | We process account data, IP addresses, payment metadata and support content of users in Nigeria | Lawful basis, privacy notice, data-subject rights workflow, breach notification to NITDA, data-processing agreements with every processor, retention schedule | Founder + counsel |
| GDPR / UK GDPR (if EU users) | Likely for a developer audience with paying customers in Europe; Article 3 extraterritorial reach if we target EU users | Same as NDPA plus: 72-hour breach notification to the supervisory authority, DPA template, SCCs for any non-EU processor, cookie consent, transfer impact assessment | Counsel |
| CBN / payment licensing | Taking card or transfer payments for hosting in Nigeria can bring us inside the payments regulator's perimeter | Do not touch customer funds: settle through a licensed processor and treat the flow as an agent arrangement. Written confirmation from counsel before launch, and before adding any wallet, crypto or split-payment feature | Counsel + founder |
| Anti-money-laundering and fraud | Refunds, crypto payments and reseller programmes create laundering risk | KYC-lite for refunds and any crypto, sanctions screening of the customer base, and a record of who paid and from where | Founder |
| Copyright (DMCA / UKCDR) | We host customer content and will receive takedown notices | A published process, a designated agent, fast response, counter-notice handling, repeat infringer policy, evidence retention, and counter-notice restoration | Founder + counsel |
| Child sexual abuse material | Mandatory reporting duties apply to hosts in many jurisdictions, with short deadlines | Detection and reporting route, 24-hour internal response target, evidence preservation, trained responder, and cooperation with INHOPE and the national hotline | Founder + counsel |
| Content prohibited in Nigeria | We host content for a Nigerian audience, and some categories are criminalised locally | An acceptable-use policy written with Nigerian counsel that states the rules plainly, plus a notice-and-takedown process that can act on a valid complaint without adjudicating the underlying dispute | Counsel |
| Sanctions and export control | Serving users in embargoed jurisdictions or listed parties creates legal exposure | Sanctions screening of signups, a restricted-jurisdiction list, and monitoring of the customer base | Founder |
| Records and evidence | Lawful process, disputes and abuse investigations all need evidence | Define what we log, how long we keep it, who can access it, and how we produce it | Engineer + founder |
| Supplier risk (host, DNS, payment, email) | Our suppliers carry obligations we inherit, and their outages are our outages | DPAs with breach-notice terms, sub-processor register, right to audit, and a documented exit plan for each critical supplier | Founder |

### 7.2 Acceptable use policy — the rules we will actually enforce

Long policies are not read and not obeyed. Ours should be two pages, plain English, with examples drawn from what Nigerian developers actually build, and with the consequences stated once, clearly.

**Permitted**

- Websites, APIs, webhooks, bots, game servers, chat and realtime services, personal projects, commercial applications, and anything else lawful.
- Development, staging and production workloads on the same instance, separated by labels.
- Self-hosted mail for a single domain using a transactional delivery provider.

**Prohibited (and the enforcement path for each)**

**Table 16 — Acceptable use, with the enforcement path for each category**

| Category | Examples | Enforcement |
|---|---|---|
| Malicious code | Ransomware, botnets, credential stealers, malware distribution | Immediate suspension, evidence preserved, report where legally required |
| Phishing and fraud | Credential harvesting pages, fake login screens, one-click scam pages | Immediate suspension, and we will notify the affected brand where that helps them |
| Spam and bulk mail | Unconsented mail, purchased lists, mail relays | Suspension; we may block outbound mail permanently and tell the customer why |
| Child sexual abuse material | Any content of this kind, in any form | Immediate suspension, preservation of evidence, report to the authorities and the hotline — no notice to the customer first |
| Content unlawful in Nigeria | Materials whose distribution is criminalised locally, including certain hate speech and material about the same-sex relationship that is criminalised in Nigeria | Notice and, where appropriate, immediate action — the policy is written with counsel so the boundaries are unambiguous |
| Gambling and lottery without a licence | Unlicensed sports betting and lottery operations | Suspension until a licence is shown, with a written warning first |
| Regulated financial activity | Deposit-taking, FX trading, or payment processing without the relevant licence | Suspension and referral to the regulator where legally obliged |
| Copyright infringement | Pirated films, music, software, game assets | Notice and takedown, with counter-notice restoration |
| Proxy and resale abuse | Reselling our capacity as a proxy without a reseller agreement, Tor exit nodes, open relays | Suspension; open relays are removed immediately |
| Crypto mining | Using the instance to mine | Suspension — this is a capacity and cost issue as well as a policy one |
| Scanning and abuse of others | Scanning the shared IP or other tenants, credential stuffing against other customers | Suspension, and the evidence goes to the affected customer if they want it |
| Resource abuse | Sustained traffic that degrades the node for other tenants | Rate limiting first, then suspension of the offending tenant only |

### 7.3 Takedown, abuse and law enforcement runbook

This must exist as a document before the first complaint, and the person on call must have read it.

1. **Intake:** a single monitored address, `abuse@nairacloud.xyz`, that resolves to a monitored inbox and a documented escalation path. Legally significant notices also get a dedicated legal address.
2. **Triage within 4 hours:** classify the request as CSAM, copyright, other illegal content, privacy, abuse, or a general enquiry. The clock and the required action differ by class.
3. **Preserve evidence before acting:** snapshot the site content, the relevant access logs, the customer account record, and the instance state. Retain according to the schedule, and never destroy evidence for an active matter.
4. **Act:** for CSAM, suspend immediately and report — the customer is not notified first. For copyright, follow the notice and counter-notice process. For general abuse, warn, then suspend.
5. **Notify:** template messages for each scenario — acknowledgement, suspension notice, counter-notice restoration, and a law-enforcement response. Pre-written and reviewed, not improvised under pressure.
6. **Record everything:** every action in an abuse log with timestamp, actor, reason code and evidence reference. This log is also what we show a regulator or a court.
7. **Escalate:** if a notice requires blocking at the edge for a domain rather than an instance, the edge must support a domain-level deny list, applied and audited like any other change.

### 7.4 Law enforcement and legal process

- **Verify before you disclose.** A valid legal request must come from the correct authority, for the correct jurisdiction, with the right identification and scope. Requests for data outside our legal reach are declined politely with a reference to our policy.
- **Disclose what is asked for, no more.** Produce the specific records within scope, with a record of what was produced and to whom.
- **Data preservation is separate from disclosure.** We can preserve data on request, including for agencies without power to compel us, where our law allows it.
- **Cross-border complexity is real.** Requests that reach us through another jurisdiction's process raise conflicts of law. Publish a clear policy, engage counsel, and never improvise in an email.
- **Transparency.** Publish a short annual transparency report: number and type of requests, categories, response times. This is a trust signal with enterprise customers and reduces the incentive to attack us with legal process.

### 7.5 Records we keep, and for how long

**Table 17 — Retention schedule. Publish it in the privacy policy and enforce it in code with a scheduled job.**

| Record | Contents | Retention | Access |
|---|---|---|---|
| Edge access logs | Timestamp, tenant, hostname, method, path, status, bytes, client IP, user agent | 30 days hot, 90 days archive | Engineering, on need, audited |
| Control-plane audit log | Who did what: instance created, site added, domain attached, port published, certificate revoked, suspension | 2 years | Founder and engineering leads |
| Abuse evidence | Content snapshots, notices, correspondence, actions taken | As long as the matter requires, then 3 years | Restricted, case-by-case |
| Account data | Email, name, plan, verification state, payment reference (not card data) | Life of account + 2 years | Support, on need |
| Instance metrics | CPU, memory, disk, network counters, restart events | 13 months | Tenant and engineering |
| SSH and administrative logs | Login events, key changes, administrative actions | 2 years | Engineering, audited |

### 7.6 Launch gate — legal

- Privacy policy published, covering NDPA and GDPR where relevant, with data categories, purposes, retention, processors and contact details.
- Acceptable-use policy published, two pages, with enforcement categories as in table 16.
- Terms of service and SLA, with a clear distinction between free and paid plans, and an explicit limitation of liability and a Lagos jurisdiction clause.
- `abuse@` and `legal@` addresses live, monitored, with an escalation path and a response SLA published.
- Written confirmation from counsel on payment licensing, and a decision to settle through a licensed processor.
- Takedown runbook written, templates drafted, and one dry run performed by two people who have never done it before.
- Data-processing agreements signed with the host, the DNS provider and the payment processor.
- Certificate of incorporation, tax registration, and the right business registrations in place.

---

## SECTION 8 — Additional recommendations

Everything below is my own recommendation rather than a compliance necessity. Some of it is cheap and high leverage, some is a roadmap, and one of them turns an audit tool we already use into a product.

### 8.1 Watchbot — our monitoring product

During the six audit rounds we have effectively been running a prototype of this by hand: probing the node from outside, checking certificates, checking whether the platform's own claims were true, and reporting the difference to the founder on Telegram. That is the product.

- **What it monitors.** Every published endpoint of every instance from multiple vantage points — HTTP status, certificate expiry, DNS resolution, port reachability — plus the platform's own surfaces (the edge, the control API, the wildcard DNS).
- **What makes it sellable.** Customers do not want to hear that their app is down from their own monitoring after the fact. They want to know the platform noticed first, and to be told what changed.
- **Why we can build it faster than anyone else.** We own the platform. Our own monitoring needs are the same as our customers' needs, so the first version is dogfooding.
- **Distribution.** Status page per instance, email and Telegram/webhook alerts, and a monthly reliability report per tenant. Sell it as a paid add-on, or as a trust signal on the free tier that graduates into a subscription.

### 8.2 A dedicated IPv6 per instance

This is the cheapest reputation isolation available to us, and it solves a problem we have not fully realised yet: with one shared IPv4, one tenant's spam damages every other tenant's deliverability.

- Providers hand out IPv6 space in large blocks — a `/64` per instance costs nothing extra and gives each tenant 65 billion addresses.
- Each instance can publish on its own IPv6 while sharing the IPv4 for legacy traffic. Reputation becomes per-tenant.
- It also gives customers a stable address that survives a future multi-node architecture, which a shared IPv4 never will.
- Requires the edge and the container networking to support dual stack, and a decision about whether customers' applications must bind both stacks. Test with Node, nginx and Postgres early — the gotcha is applications that bind IPv4 only.

### 8.3 One-click application templates

The fastest way for a customer to a working site is to not configure anything. A template should create the site, generate a reverse-proxy configuration inside the guest, and give a working URL in under a minute.

<!-- **Table 18 — Template marketplace. Each template is a container image plus a site definition, which is exactly the data model in appendix C.** -->

| Template | What it does | Value for the customer |
|---|---|---|
| WordPress | Container with PHP-FPM and nginx, site pre-created on port 80 | The most common request in the region; from zero to a live site in one click |
| Ghost / Strapi / n8n | Container plus site on the right port with a generated Caddyfile | Publishers and app builders get a working install without reverse-proxy knowledge |
| Static site (Next / Vite / Nuxt) | Build step plus a static server | CI-to-live in minutes, and it teaches the customer the site-per-app model |
| API starter | A minimal FastAPI or Express service with a health endpoint | Shows the API pattern, the `X-Forwarded-Proto` convention and the site label model |
| Jupyter / Ollama | Long-running services with a note about memory limits | Developers get an environment they cannot run locally, with the trade-off stated plainly |

### 8.4 Idle reaping for the free tier

Free tiers are where cost and abuse meet. A simple rule: an instance with no meaningful CPU, no network activity and no SSH session for 30 days is suspended, not deleted. The customer is warned twice, their data is kept for 60 days, and resuming is one click.

- **Suspend means:** instance stopped, data intact, hostname and site routes preserved, one click to resume.
- Warn at 14 days and 3 days before suspension, by email and in the panel.
- This is also a security control: miners and spam hosts have no traffic, so they get reaped, and the fleet stays clean.

### 8.5 Developer experience as a growth engine

- **A CLI.** `ncloud instance create`, `ncloud site add`, `ncloud domain attach`, `ncloud ssh`. Infrastructure tools are how developer platforms get adopted inside companies, because they fit into existing CI.
- **A Terraform provider.** For agencies and engineering teams, declarative infrastructure is how they provision anything at scale. This is a direct acquisition channel.
- **A public API with a stable contract.** The control API already exists behind 8443. Version it, document it, and add a webhook system so customers can react to events instead of polling.
- **Webhooks out of the box.** Instance created, site live, certificate expiring, quota at 80%, suspension. And a Telegram channel, because our users are on Telegram and integrations are cheaper than documentation.

### 8.6 Tenancy fairness, in the engine

The edge is shared. If one tenant's traffic is heavy, other tenants must not feel it. Concretely: weighted request scheduling, per-tenant connection ceilings, per-tenant bandwidth caps, and a priority tier for paid plans that reserves headroom. This is invisible when it works and the difference between a platform and a shared VPS when it does not.

### 8.7 What we should deliberately not build yet

Restrained scope is a security feature. These are tempting and premature: managed databases (huge operational and legal surface), Kubernetes exposure (a different product), email sending on shared IPs (reputation suicide), <!-- a public marketplace of third-party templates before we can police them, --> and multi-region before a single region is reliable.

**The one exception.** Backups. Customers will ask, the panel already has a Backups tab, and the question "what happens if I lose my data" is the one that loses deals. Scheduled, encrypted, off-host, with one-click restore, is a small feature with a large sales effect.

### 8.8 My honest assessment

The architecture you have is right. One edge, hostname routing, per-site certificates, strict cert scoping — that is the design most hosting platforms converge on, and you have it working. The gap is not architecture, it is finishing and polishing: per-site DNS automation, a cgroup value, a panel that tells the truth, and a Networking tab that a Nigerian developer can use without reading a manual. Fix those four and you are launchable. Everything else in this document is about not screwing up while you grow — which is where platforms usually fail: not from bad architecture, but from an unfashionable port left open, a customer running a phishing page, and a complaint nobody answered.

---

## SECTION 9 — Prioritised roadmap

Ordered by what unblocks the most customers per day of work. P0 is the launch gate; P1 is what makes the platform pleasant to run and grow on; P2 is what makes it defensible.

### 9.1 P0 — launch gate (do these before the first paying customer)

**Table 19 — P0 items. None of these require new architecture.**

| ID | Item | Effort | Acceptance test | If skipped |
|---|---|---|---|---|
| P0-1 | Automate per-site A records for NairaCloud site hostnames | 1 day (control-plane DNS automation) | `dig +short <instance>.nairacloud.xyz` returns the hosting node's IP and the URL serves the site over a trusted certificate | Every branded URL 404s. The product has no public face |
| P0-2 | Set a swap allowance for instance cgroups (`memory.swap.max`) | 1 hour + template change | Allocating beyond the plan limit in an instance does not OOM-kill the process; it slows down and recovers | Customers get OOM-killed at 512MB. This is the top reason a cheap plan fails a real app |
| P0-3 | Stop writing the root password to the instance filesystem | 1 hour | `grep` for the password in the instance filesystem returns nothing; the password is shown once in the panel and stored in the control plane only | Any process in the instance can read the credentials. It is also a regression we already fixed once |
| P0-4 | Unregister the control API from the public internet | 1 day | 8443 is unreachable from the public internet and reachable from the management network; no customer-visible feature breaks | A permanently 401 endpoint is a permanent target and a permanent liability |
| P0-5 | Key-only host SSH, no password authentication | 2 hours | `ssh -o PreferredAuthentications=password` to the host is rejected; the break-glass credential is in a password manager | The highest-value target on the platform is protected by a password |
| P0-6 | Publish privacy policy, AUP, terms, and `abuse@` with SLAs | 3 days + counsel | The documents are live, linked from the panel and from the footer of every email | The first complaint has nowhere to land, and the first real dispute has no paper trail |
| P0-7 | Edge per-tenant limits: request rate, body size, connection ceiling | 2 days | A synthetic load test shows one tenant saturating its own limits while a second tenant on the same node keeps normal latency | One customer can degrade the platform for everyone, and we cannot prove fairness |
| P0-8 | Panel truthfulness: one source of truth for port, OS, and status | 2 days | After a rebuild, the panel shows the new SSH port and OS within 30 seconds; the health check dials the published port rather than reading process state | Customers copy a command that does not work. We saw this three times in six audit rounds |

### 9.2 P1 — make it good (first paying customers to first hundred)

**Table 20 — P1 items, in the order we would build them.**

| ID | Item | Effort | Acceptance test |
|---|---|---|---|
| P1-1 | Networking tab rebuilt to the section 4 spec | 1 week | A first-time customer gets a public URL without asking for help (test with 5 people who have never seen the panel) |
| P1-2 | Pre-create the web site on port 80 at provisioning | 2 hours | A new instance has a working site card before the customer deploys anything |
| P1-3 | Custom domain flow with provider-aware DNS instructions | 1 week | A customer attaches a domain on Cloudflare without a support ticket |
| P1-4 | Published TCP ports: quota, platform allocation, warning copy | 2 days | Free tenants cannot exceed 3 published ports; the public port is chosen by the platform |
| P1-5 | SNI-based shared TCP surface (raw TCP without one port per customer) | 1 week | Two tenants share one public port and are demultiplexed correctly |
| P1-6 | Idle reaping for the free tier with warnings | 2 days | An idle instance is suspended with notice, and resumes in one click |
| P1-7 | Backups: scheduled, encrypted, off-host, one-click restore | 1 week | A customer restores a 30-day-old site into a fresh instance in under 10 minutes |
| P1-8 | Per-tenant IPv6 (`/64` per instance) | 1 week | An instance publishes on its own IPv6; reputation is not shared |
| P1-9 | Application templates (WordPress first, then Ghost/n8n/Static/API) | 1 week each | A template produces a working site in under 60 seconds |
| P1-10 | Webhooks and alerts: Telegram, email, Discord | 3 days | A customer is notified within 30 seconds of their site going down |

### 9.3 P2 — make it defensible (scale, revenue, enterprise)

**Table 21 — P2 items.**

| ID | Item | Effort | Value |
|---|---|---|---|
| P2-1 | CLI and Terraform provider | 2 weeks | The channel agencies and enterprise use to provision infrastructure |
| P2-2 | Watchbot sold as a product | 2 weeks | Our own reliability tooling, monetised, and a differentiator against bare VPS resellers |
| P2-3 | Dedicated IPv4 for paid tiers | 1 week + recurring cost | Removes the shared-reputation objection for serious customers |
| P2-4 | Firewall rules per instance (inbound CIDR, egress policy) | 1 week | The most requested missing feature once traffic grows |
| P2-5 | Bring-your-own-DNS via registrar API with TOTP | 1 week | Removes the manual A-record dance and the certificate-issuance wait |
| P2-6 | SLA and credit policy for paid plans | 1 week + counsel | Required to sell to enterprises |
| P2-7 | Private networking between instances (overlay network) | 2 weeks | Enables microservices across instances and moves databases to private ports |
| P2-8 | Second node, with the edge able to route to either | 3 weeks | Removes the single point of failure that every customer will eventually ask about |
| P2-9 | Transparent abuse and transparency reporting | 2 days | Trust signal, and it shortens legal processes |
| P2-10 | Status page and public incident history | 2 days | Customers forgive outages; they do not forgive being surprised |

### 9.4 Sequencing advice

**How to sequence the work.** P0 first, and in the order listed, because each item unblocks the next and all of them are small. Then P1 in the order listed: the Networking tab and the pre-created site are what convert a signup into a live site, and that is the metric the business actually depends on. P2 should be driven by customer pull, not by our impatience — the two items to move up early are backups (they lose deals) and CLI or Terraform (they acquire customers). Do not start P2 work before the P0 list is finished and the panel is telling the truth.

---

## SECTION 10 — Appendices

### A. Target node scan

The scan we should be able to show a customer, a journalist, or a penetration tester without embarrassment.

**Figure 6 — Target state. Two HTTP ports and one managed TCP surface.**

```text
$ nmap -sV -sC -p 1-10000 62.171.155.107

Host is up (0.14s latency).
Not shown: 9997 closed tcp ports (reset)

PORT      STATE   SERVICE  PRODUCT
80/tcp    open    http     Caddy
443/tcp   open    ssl/http Caddy
2443/tcp  open    tcp      NairaCloud TCP multiplexer
9999/tcp  closed  tcp      -
# per-tenant TCP: no longer visible (demultiplexed on 2443)
```

### B. Edge configuration reference

The shape of the edge config the control plane should generate. The important properties: sites are generated from the database, unknown hosts get a clean 404, and no route is ever a catch-all that serves tenant content.

**Figure 7 — Edge config skeleton. Note the deliberate absence of a catch-all proxy.**

```caddyfile
# generated by the control plane - do not hand edit
{
    email {$ACME_EMAIL}
    servers {
        trusted_proxies static private_ranges
    }
}

# per-site routes, one per registered site
{$INSTANCE}.nairacloud.xyz {
    tls {$ACME_EMAIL}

    @acme path /.well-known/acme-challenge/*
    handle @acme {
        respond "unknown challenge" 404
    }

    reverse_proxy {$INSTANCE_IP}:{$ORIGIN_PORT} {
        header_up X-Forwarded-Proto {scheme}
        header_up X-Forwarded-Host {host}
        transport http {
            read_timeout 60s
            write_timeout 60s
        }
    }

    request_body {
        max_size 16MB
    }
}

# the fallback: never a tenant
:80 {
    redir https://{host}{uri} permanent
}

:443 {
    respond "No site configured" 404
}
```

### C. Data model

**Figure 8 — The tables the panel, the edge generator, the health checker and the abuse workflow all read from. One source of truth.**

```text
instances
---------
id            uuid pk
name          text            unique per tenant, used in the hostname
tenant_id     uuid fk
node_id       uuid fk
container_ip  inet            assigned by the runtime, not customer-visible
ssh_port      int             allocated by the platform, unique per node
os_image      text
plan_id       uuid fk
state         enum(provisioning, running, suspended, terminated)
created_at    timestamptz

sites  -- one row per customer HTTP endpoint
--------------------------------------------
id            uuid pk
instance_id   uuid fk
label         text            'web', 'api', 'docs' (unique per instance)
origin_port   int             port inside the container
public_host   text            <instance>.nairacloud.xyz
custom_domain text null       attached hostname, unique platform-wide
cert_state    enum(pending, issuing, valid, failed, revoked)
health_state  enum(ok, starting, unreachable, paused)

published_ports  -- raw TCP
----------------------------
id            uuid pk
instance_id   uuid fk
public_port   int             unique per node, platform-allocated
origin_port   int             inside the container
purpose       text            'database' | 'game' | 'mqtt' | 'other'
state         enum(active, released)

audit_log  -- never updated, never deleted
------------------------------------------
id            uuid pk
actor         text            user id or system
action        text            'site.created', 'domain.attached', 'port.published',
                              'instance.suspended', 'legal.disclosure'
target        text
metadata      jsonb
created_at    timestamptz
```

### D. Abuse runbook — one-page checklist

1. Identify the class of complaint and the clock that applies to it.
2. Preserve evidence first: snapshot the content, export the relevant logs, record the account state.
3. For CSAM: suspend immediately, do not notify the customer first, report to the authority and the hotline, and keep the evidence.
4. For copyright: acknowledge within 24 hours, suspend the specific site, and serve the counter-notice process.
5. For abuse and AUP breaches: warn once with a deadline, then suspend the instance or the port.
6. Record every action in the audit log with a reason code.
7. Send the templated response, copy the abuse log, and set a review date.

### E. Severity matrix

**Table 22 — Severity definitions, so nobody argues about the label during an incident.**

| Severity | Definition | Examples | Response |
|---|---|---|---|
| SEV1 | Platform-wide outage or active compromise | Edge down, certificate failure across all sites, control plane exposure, data leak | Page immediately, 15-minute acknowledgement, all hands, status page update |
| SEV2 | Major degradation or a subset of tenants affected | One node's cgroup limits wrong, certificates expiring en masse, abuse saturating the edge | Acknowledge within 1 hour, fix within 4 hours, customer notice |
| SEV3 | Isolated defect with a workaround | One panel bug, one site type misrouted | Next business day, tracked publicly in the changelog |
| SEV4 | Cosmetic or documentation | Copy tweak, layout nit | Backlog, with customer-visible changelog when batched |

### F. Edge test plan

The harness we built during the audit should become a permanent test suite that runs on every edge config change.

**Table 23 — Permanent edge test suite. Twelve checks, run on every change.**

| Test | Expected result |
|---|---|
| Request with an unregistered Host | 404 with a neutral body, never tenant content |
| Request with a registered Host and a dead origin | 502 or 503, never another tenant's site |
| TLS handshake with a host we do not own | No certificate issued; only the platform's own cert or a handshake failure |
| Certificate scope | Exactly the registered hostname; SAN list contains nothing else |
| Header passthrough | `X-Forwarded-For` is the real client IP; `X-Forwarded-Proto` is correct; Host matches the customer's expectation |
| WebSocket upgrade | 101 response and a working bidirectional stream |
| Body size limit | Requests over the cap are rejected with 413 |
| Rate limit | The offending tenant is throttled; other tenants are unaffected |
| Slowloris | Connections are dropped after the timeout, and the edge keeps serving |
| Instance isolation | A tenant cannot resolve, reach, or observe another tenant's IP, filesystem, process or metadata |
| Swap behaviour | A process exceeding the plan limit degrades instead of being OOM-killed |
| Certificate renewal | A cert near expiry renews without a customer-visible gap |

### G. Glossary

**Table 24 — Glossary.**

| Term | Meaning in this document |
|---|---|
| Edge | The Caddy layer on the node that terminates TLS and routes by hostname |
| Origin | The port inside the customer's instance where their application listens |
| Site | One customer HTTP endpoint: a label, an origin port, a hostname and a certificate |
| Label | The customer-chosen word in a hostname, for example `web` or `api` |
| Published port | A raw TCP port on the node that forwards to a port inside an instance |
| Instance | One container with its own filesystem, network namespace and resource limits |
| Node | One physical host running the edge, the runtime and the control-plane agents |
| cgroup | The kernel mechanism that enforces memory, CPU and swap limits per instance |
| On-demand TLS | Issuing a certificate the first time a hostname is requested — safe only when restricted to hostnames we own |
| Ask policy | A Caddy mechanism that consults an internal endpoint before issuing a certificate for a hostname |
| sslip.io | A public DNS service that resolves any hostname containing an IP address to that address — a convenient test alias for a shared-IP platform |
| Watchbot | Our proposed external monitoring product, built from the audit tooling |

---

*End of document. Version 1.0, 21 October 2026. Grounded in six live audit rounds against node 62.171.155.107 and four working sessions with engineering. Revise after the P0 list ships — the target scan in appendix A and the P0 acceptance tests are the yardstick for version 1.1.*
