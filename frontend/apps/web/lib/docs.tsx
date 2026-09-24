import type { ReactNode } from "react";
import { TerminalPreview } from "@nairacloud/ui";

export type DocSection = { slug: string; title: string; description: string; body: ReactNode };

const splash = (text: string) => `root@prod-api-01:~# ` + text;

export const DOCS: DocSection[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    description: "The first ten minutes with NairaCloud — accounts, plans, and your first instance.",
    body: (
      <>
        <h2>What NairaCloud is</h2>
        <p>NairaCloud rents cloud instances, priced in naira and paid through Paystack. No dollar card, no forex math, no surprise bank conversions — what the pricing page says, your card pays in naira.</p>
        <ul>
          <li>Instances run Ubuntu 22.04, Ubuntu 24.04, or Debian 12 on our own hardware.</li>
          <li>Each instance gets a public IPv4, root SSH access, and a daily backup window.</li>
          <li>You pay per month, pro-rated when you move between plans mid-billing.</li>
        </ul>
        <h2>Create an account</h2>
        <p>Sign up with an email and a password of eight or more characters with a letter and a number. We send a six-digit verification code before you deploy. From then on, a single Paystack card on file covers every instance.</p>
        <h2>Your first deploy</h2>
        <p>Head to the dashboard and pick <span className="font-mono">Deploy Instance</span>. You choose a plan, an operating system, an SSH key, and a hostname — the whole flow is five short steps and takes about a minute.</p>
        <p>Three things to know before you start:</p>
        <ul>
          <li>Your SSH key must be added before deploy — the wizard can auto-generate one or let you paste an existing public key.</li>
          <li>The FREE plan has no SLA and is first to stop when capacity tightens. Production work sits on STARTER and up.</li>
          <li>You are billed the moment provisioning begins.</li>
        </ul>
      </>
    ),
  },
  {
    slug: "creating-an-instance",
    title: "Creating an instance",
    description: "Plan, OS, key, hostname, review — the deploy flow end to end.",
    body: (
      <>
        <h2>The five steps</h2>
        <ol>
          <li><strong>Plan</strong> — STARTER for websites and small APIs, BASIC for bots and backends, STANDARD for production, PRO when hardware frees up.</li>
          <li><strong>Operating system</strong> — Ubuntu 24.04, Ubuntu 22.04, or Debian 12.</li>
          <li><strong>SSH key</strong> — pick an existing key, auto-generate one in the browser, or paste a public key. Keep the private half with you; we never store it.</li>
          <li><strong>Hostname</strong> — lowercase letters, digits, and hyphens only, starting with a letter, 3–63 characters. It becomes your instance identity in the dashboard.</li>
          <li><strong>Review</strong> — spec, price, and total due shown once more. Confirm and provisioning begins.</li>
        </ol>
        <h2>What provisioning means</h2>
        <p>We reserve hardware, write the disk, boot the OS, and open the network. The wizard plays a live checklist; most instances are reachable within a couple of minutes. You get:</p>
        <ul>
          <li>A public IPv4 — <span className="font-mono">102.89.x.x</span>, reachable over SSH on port 22.</li>
          <li>Root access with your key. No password is ever assigned.</li>
          <li>40GB–320GB SSD depending on plan.</li>
        </ul>
        <h2>Start, stop, rebuild, delete</h2>
        <ul>
          <li><strong>Stop</strong> — shuts the machine down cleanly. Storage and IP are kept; monthly cost stops.</li>
          <li><strong>Start</strong> — powers it back on. You keep the same IP.</li>
          <li><strong>Rebuild</strong> — wipes the disk and reinstalls the OS. The public IP changes unless you hold a reserved IP (STANDARD and up).</li>
          <li><strong>Delete</strong> — destroys the instance. You must type the hostname to confirm; after 24 hours the IP returns to the pool.</li>
        </ul>
      </>
    ),
  },
  {
    slug: "ssh-access",
    title: "SSH access",
    description: "Keys, fingerprints, and the one-liner into your box.",
    body: (
      <>
        <h2>Adding an SSH key</h2>
        <p>In the dashboard under <em>SSH Keys</em>, choose <strong>Auto-generate</strong> to create an ed25519 keypair in your browser. Download the private key once — we only store the public half and fingerprint. You can still paste an existing <span className="font-mono">.pub</span> file instead.</p>
        <TerminalPreview lines={["# Optional: generate locally instead", "$ ssh-keygen -t ed25519 -C you@nairacloud", "$ cat ~/.ssh/id_ed25519.pub", splash("ssh-ed25519 AAAAC3NzaC1lZD… you@nairacloud")]} />
        <h2>Connecting</h2>
        <p>From the instance detail page, copy the connect line and run it from a machine holding the private key.</p>
        <TerminalPreview lines={["$ ssh root@102.89.13.22", "Welcome to Ubuntu 24.04 LTS (GNU/Linux 5.15.0-91 x86_64)"]} />
        <h2>Key rotation</h2>
        <ul>
          <li>Add the new public key first, verify you can log in, then remove the old one.</li>
          <li>Revoking a key at the dashboard only affects future deploys — it does not lock the key out of running instances.</li>
          <li>Lost your private key? Rebuild the instance with a fresh key. The old disk is unrecoverable by design.</li>
        </ul>
        <h2>Console</h2>
        <p>Every instance carries a browser console as a fallback when your network blocks SSH. Interactive input lands with the realtime backend; the console in the dashboard is read-only today.</p>
      </>
    ),
  },
  {
    slug: "networking-firewall",
    title: "Networking & firewall",
    description: "Public IPs, reserved IPs, and the ports we let in.",
    body: (
      <>
        <h2>Public IPv4</h2>
        <p>Every instance ships with a public IPv4. The address is stable across rebuilds and start/stop cycles; it only changes if you delete and re-create the instance.</p>
        <h2>Reserved IPs</h2>
        <p>On STANDARD and up you can pin an address so a rebuild keeps it. Reserved IPs cost ₦500/mo and the address stays yours while the account is active.</p>
        <h2>Firewall defaults</h2>
        <p>New instances start with SSH (22) open to the world and everything else closed. You can open specific ports from the Networking tab; rules apply within a minute.</p>
        <ul>
          <li>Port 25 (SMTP) is blocked on every plan — <span className="font-mono">SendGrid</span>, <span className="font-mono">Postmark</span>, or <span className="font-mono">SES</span> are the right way to send mail at scale.</li>
          <li>ICMP is allowed so <span className="font-mono">ping</span> and traceroute work.</li>
          <li>IPv6 is on the roadmap; NAT'd egress keeps things simple until then.</li>
        </ul>
        <h2>DNS</h2>
        <p>Point an A record at your instance IP at your registrar. We don't run nameservers — keep DNS wherever you already have it.</p>
      </>
    ),
  },
  {
    slug: "billing-subscriptions",
    title: "Billing & subscriptions",
    description: "Naira pricing, Paystack cards, pro-rating, invoices, and the grace window.",
    body: (
      <>
        <h2>How you're charged</h2>
        <ul>
          <li>Prices are per-instance, per-month, in naira. Currency conversion is the card network's problem, never yours.</li>
          <li>You're billed the moment provisioning starts; the card on file is charged via Paystack.</li>
          <li>Moving up or down a plan pro-rates the difference to the next billing day.</li>
        </ul>
        <h2>Subscriptions</h2>
        <p>The Billing → Subscriptions page lists one subscription per instance. Manage there to change plans; cancellations switch billing off at the end of the paid period.</p>
        <h2>Grace period</h2>
        <p>If a payment fails you get a three-day grace window. The banner appears on the dashboard, payment methods update in one place, and instances keep running. After the window, instances suspend; nothing is deleted for fourteen more days.</p>
        <h2>Invoices</h2>
        <p>Every charge produces a naira invoice under Billing → Invoices, downloadable as PDF. VAT-registered customers get invoices listing VAT separately.</p>
      </>
    ),
  },
  {
    slug: "api-reference",
    title: "API reference",
    description: "Script your cloud — deploy, start, stop, rebuild, delete, all over HTTPS.",
    body: (
      <>
        <h2>Keys and scopes</h2>
        <p>API keys are created under <em>API &amp; Keys</em>. Keys are shown once at creation and carry a <span className="font-mono">ncak_</span> prefix so you can spot them in logs. The current scope is <span className="font-mono">maintain</span> — the same reach as the console. Fine-grained scopes arrive with the API.</p>
        <h2>Sending a request</h2>
        <TerminalPreview lines={['$ curl -s https://api.nairacloud.xyz/v1/instances \\', '    -H "Authorization: Bearer ncak_…"']} />
        <p>Every response is JSON. Errors carry a stable machine code on <span className="font-mono">code</span> and a sentence on <span className="font-mono">message</span>.</p>
        <h2>Lifecycle</h2>
        <ul>
          <li><span className="font-mono">POST /v1/instances</span> — deploy (plan, os, key, hostname).</li>
          <li><span className="font-mono">GET /v1/instances</span> — list. Each instance: id, hostname, status, ip, plan, region.</li>
          <li><span className="font-mono">POST /v1/instances/:id/start | /stop | /rebuild</span> — lifecycle.</li>
          <li><span className="font-mono">DELETE /v1/instances/:id</span> — delete after confirmation.</li>
        </ul>
        <p>The full OpenAPI reference is auto-generated and lands the day the API does. Until then the console dashboard exercises the same contract.</p>
      </>
    ),
  },
];