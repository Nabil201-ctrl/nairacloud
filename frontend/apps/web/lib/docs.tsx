import type { ReactNode } from "react";
import { TerminalPreview } from "@nairacloud/ui";

export type DocSection = { 
  slug: string; 
  title: string; 
  description: string; 
  body: ReactNode;
  related?: string[];
  illustration?: string;
};

function Illustration({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="my-8 overflow-hidden rounded-xl border border-border bg-[#09090b]">
      <img
        src={src}
        alt={alt}
        className="mx-auto h-auto w-full max-h-[420px] object-contain"
        loading="lazy"
      />
    </div>
  );
}

const splash = (text: string) => `root@your-server:~# ` + text;

function TryIt({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mt-10 rounded-md border border-accent/40 bg-accent/5 p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent">Practical -- try it now</p>
      <h3 className="mt-2 text-lg font-bold tracking-tight text-text">{title ?? "Walk through it yourself"}</h3>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-text-muted">{children}</div>
    </div>
  );
}

export const DOCS: DocSection[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    description: "The first ten minutes with NairaCloud -- accounts, plans, and your first server.",
    related: ["creating-an-instance", "ssh-access", "billing-subscriptions"],
    illustration: "/illustrations/getting-started.webp",
    body: (
      <>
        <Illustration src="/illustrations/getting-started.webp" alt="Getting started with NairaCloud - server deployment flow" />
        <h2>What NairaCloud is</h2>
        <p>NairaCloud rents you a little server in the cloud, priced in naira and paid through Paystack. No dollar card, no forex math, no surprise bank conversions -- what the pricing page says is what your card pays.</p>
        <ul>
          <li>Your server (we call it an <em>instance</em>) runs Ubuntu 22.04, Ubuntu 24.04, or Debian 12.</li>
          <li>Every instance is reachable on a public IP with root access over SSH.</li>
          <li><strong>Network modes:</strong> <code className="font-mono">routed</code> (dedicated public IPv4, SSH on port 22) or <code className="font-mono">shared</code> (host IP + unique SSH port).</li>
          <li><strong>Capability profiles:</strong> <code className="font-mono">minimal</code> (max isolation, read-only rootfs), <code className="font-mono">docker</code> (Docker-in-Docker, default for apps), <code className="font-mono">full</code> (privileged, dedicated plans only).</li>
          <li>You pay per server, per month, in naira. A plan change takes effect immediately; your next invoice uses the new price.</li>
        </ul>
        <h2>Join the waitlist</h2>
        <p>Early access is invite-only for now. Join the waitlist at join.nairacloud.xyz with your email. When your seat opens, you'll get an invite to get started and deploy.</p>
        <h2>Your first deploy</h2>
        <p>Go to the dashboard and pick <span className="font-mono">Deploy Instance</span>. You choose a plan, an operating system, an SSH key, and a name for your server. The whole flow is a handful of short steps and takes about a minute.</p>
        <ul>
          <li>Add your SSH key before you deploy -- the wizard can make one for you, or you can paste in your own.</li>
          <li>The FREE plan is for trying things out. Production work belongs on STARTER and up.</li>
          <li>You are charged the moment provisioning begins. Track status with the <code className="font-mono">/payment-status</code> endpoint.</li>
        </ul>
        <TryIt title="Get a real website running in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Deploy your first instance (STARTER is fine).</li>
            <li className="pl-2">Open the instance, copy the one-line SSH command, and run it in your terminal.</li>
            <li className="pl-2">Paste these three commands, one at a time:</li>
          </ol>
          <TerminalPreview showLineNumbers lines={[
            "$ apt update && apt install -y nginx",
            "$ systemctl enable --now nginx",
            "$ hostname -I",
          ]} />
          <p>Open the IP shown at the end in your browser -- that is your own server, live on the internet.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "account",
    title: "Your account",
    description: "Signing up, logging in, your session, API keys, SSH keys, and connecting to your server.",
    related: ["getting-started", "ssh-access", "api-reference"],
    body: (
      <>
        <h2>What your account is</h2>
        <p>Your account is your identity on NairaCloud. One account lets you provision instances on our cluster, manage them, view invoices, and pay in naira. Everything in the dashboard belongs to a single account, and you can invite team members under it later.</p>
        <h2>Signing up</h2>
        <p>On the Sign up page, enter your email and a password. A six-digit verification code arrives in your inbox. Enter that code and the account is ready -- email verification protects your account from unauthorized use.</p>
        <h2>Logging in</h2>
        <p>On the login page, enter the same email and password. You stay signed in -- the dashboard remembers you with a secure session cookie. If you are ever logged out, just sign in again with the same credentials.</p>
        <h2>Your session</h2>
        <ul>
          <li>The access cookie lasts about 15 minutes and refreshes automatically while you use the dashboard.</li>
          <li>If a request is denied because the session expired, the app retries with a refresh behind the scenes -- you will usually not notice anything.</li>
          <li>Sign out to end the session on that device. Your password, API keys, and settings stay safe.</li>
        </ul>
        <h2>API keys</h2>
        <p>Under <strong>API & Keys</strong> you can create a key for scripts and automation. It starts with <span className="font-mono">nc_live_</span> and is shown once at creation -- copy it to a password manager or CI secret, because it is not shown again. Keys currently have the same reach as the dashboard: provision, start, stop, rebuild, and delete instances.</p>
        <h2>SSH keys</h2>
        <p>Before you provision, add an SSH key under <strong>SSH Keys</strong>. You can auto-generate a keypair in your browser, or paste in an existing <span className="font-mono">.pub</span> key. We only store the public half; the private half never leaves your machine, so if you lose it there is no recovery -- download the private file once and keep it safe.</p>
        <h2>Logging in to your instance</h2>
        <p>After your instance is ready, open its page and copy the connect line -- it includes the exact port, which never changes for that server. Run it from the machine that holds the private key:</p>
        <TerminalPreview showLineNumbers lines={[
          "$ ssh root@102.89.13.22 -p 22000",
          "Welcome to Ubuntu 24.04 LTS (GNU/Linux 5.15.0-91 x86_64)",
        ]} />
        <p>That is how you log in to your instance. The browser console is on the way; today the way in is SSH.</p>
        <h2>Need help?</h2>
        <p>Open a support ticket from the dashboard. Support can help with billing, access, and anything in between.</p>
      </>
    ),
  },
  {
    slug: "creating-an-instance",
    title: "Creating an instance",
    description: "Plan, OS, key, name, review -- the deploy flow end to end.",
    related: ["getting-started", "ssh-access", "networking-firewall", "capability-profiles"],
    illustration: "/illustrations/creating-an-instance.webp",
    body: (
      <>
        <Illustration src="/illustrations/creating-an-instance.webp" alt="Creating an instance - 5 step deployment flow" />
        <h2>The five steps</h2>
        <ol>
          <li><strong>Plan</strong> -- STARTER for websites, BASIC for bots and backends, STANDARD for production, PRO for heavy loads. Each plan has a <strong>capability profile</strong> (<code className="font-mono">minimal</code>, <code className="font-mono">docker</code>, or <code className="font-mono">full</code>) and a <strong>network mode</strong> (<code className="font-mono">shared</code> or <code className="font-mono">routed</code>).</li>
          <li><strong>Operating system</strong> -- Ubuntu 24.04, Ubuntu 22.04, or Debian 12.</li>
          <li><strong>SSH key</strong> -- pick an existing key, let us generate one, or paste your own. Keep the private half safe; we never store it.</li>
          <li><strong>Name</strong> -- lowercase letters, digits, and hyphens only, starting with a letter, 3-24 characters. This is how you'll spot it in the dashboard.</li>
          <li><strong>Review</strong> -- spec, price, and total due, shown one last time. Confirm and provisioning begins.</li>
        </ol>
        <h2>Capability profiles (<code className="font-mono">capSet</code>)</h2>
        <table>
          <thead>
            <tr><th>Profile</th><th>Rootfs</th><th>Docker-in-Docker</th><th>Best for</th></tr>
          </thead>
          <tbody>
            <tr><td><code className="font-mono">minimal</code></td><td>Read-only</td><td>No</td><td>Untrusted workloads, CI, shared hosting</td></tr>
            <tr><td><code className="font-mono">docker</code></td><td>Writable</td><td><strong>Yes</strong></td><td>Apps, Docker Compose, DinD (default)</td></tr>
            <tr><td><code className="font-mono">full</code></td><td>Writable</td><td>Yes</td><td>KVM, GPU, dedicated plans only</td></tr>
          </tbody>
        </table>
        <h2>Network modes</h2>
        <table>
          <thead>
            <tr><th>Mode</th><th>Public IP</th><th>SSH</th><th>Use case</th></tr>
          </thead>
          <tbody>
            <tr><td><code className="font-mono">routed</code></td><td>Dedicated IPv4</td><td>Port 22 directly</td><td>Production apps, dedicated IP</td></tr>
            <tr><td><code className="font-mono">shared</code></td><td>Host node IP</td><td>Host port (e.g., 22003)</td><td>Cost-optimized, IPv4 conservation</td></tr>
          </tbody>
        </table>
        <h2>What provisioning means</h2>
        <p>We grab hardware, write the disk, boot the system, and open the network. The wizard plays a live checklist; most servers are reachable within a couple of minutes. You get:</p>
        <ul>
          <li>A public IP -- <span className="font-mono">102.89.x.x</span> (routed) or host IP (shared) -- reachable over SSH on the port shown in the dashboard.</li>
          <li>Root access with your key.</li>
          <li>SSD storage from 10GB on FREE up to 160GB on PRO, depending on plan.</li>
          <li>Per-instance ext4 disk image (isolated, sized to plan).</li>
        </ul>
        <h2>Start, stop, rebuild, delete</h2>
        <ul>
          <li><strong>Stop</strong> -- turns the machine off cleanly. Your files are kept; billing continues until you delete the server.</li>
          <li><strong>Start</strong> -- turns it back on. Same port, same files.</li>
          <li><strong>Rebuild</strong> -- wipes the disk and installs the system again. Your <strong>connection stays the same</strong> -- same public address, same SSH port, same key.</li>
          <li><strong>Delete</strong> -- removes the server for good. You must type its name to confirm. A new server later gets a fresh disk and a new SSH port.</li>
        </ul>
        <h2>Track provisioning status</h2>
        <p>Use the new <code className="font-mono">/v1/instances/:id/payment-status</code> endpoint to poll for <code className="font-mono">instanceStatus</code> (<code className="font-mono">RUNNING</code>, <code className="font-mono">PROVISIONING</code>, <code className="font-mono">WAITLISTED</code>) and <code className="font-mono">verified</code>/<code className="font-mono">provisioned</code> flags.</p>
        <TryIt title="Deploy a server you can actually use">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Choose Ubuntu 24.04 and let the wizard generate an SSH key for you.</li>
            <li className="pl-2">Name it <span className="font-mono">my-site</span> and confirm. Watch the checklist tick off.</li>
            <li className="pl-2">When it says Ready, copy the SSH command from the instance page and run:</li>
          </ol>
          <TerminalPreview showLineNumbers lines={["$ ssh root@102.89.13.22 -p 22000", splash("whoami"), "root"]} />
          <p>You are now inside your own server. Type <span className="font-mono">exit</span> to close the connection -- it stays running without you.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "ssh-access",
    title: "SSH access",
    description: "Keys, fingerprints, and the one-liner into your box.",
    related: ["getting-started", "creating-an-instance", "api-reference"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="SSH access - key exchange and encrypted connection" />
        <h2>What SSH is</h2>
        <p>SSH is the safe way to get into your server from your laptop. The recommended method is a <em>key</em> -- a pair of files: one public (yours to share, we keep it) and one private (never leaves your machine). You can also log in with a root password; both are covered below.</p>
        <h2>Adding an SSH key</h2>
        <p>Under <strong>SSH Keys</strong> in the dashboard, choose <strong>Auto-generate</strong> to create a brand-new keypair in your browser. Download the private key once -- we only store the public half. You can also paste in an existing public key (a file ending in <span className="font-mono">.pub</span>).</p>
        <TerminalPreview showLineNumbers lines={["# Optional: make your own key instead", "$ ssh-keygen -t ed25519 -C you@nairacloud", "$ cat ~/.ssh/id_ed25519.pub", splash("ssh-ed25519 AAAAC3NzaC1lZD... you@nairacloud")]} />
        <h2>Connecting</h2>
        <p>Open your instance's page and copy the <strong>SSH Command</strong> it shows. It already contains the correct address and port for that instance, so you never have to work them out yourself. Run it from the machine holding your private key -- you'll be greeted with the NairaCloud welcome banner.</p>
        <TerminalPreview showLineNumbers lines={[
          "$ ssh root@203.0.113.10 -p 22003",
          "  Host:             your-instance",
          "  Time:             Tue Oct  9 06:28:54 UTC 2026",
          "  Instance ID:      <your-instance-id>",
          "  Users on node:    2",
          "  Public IPv4:      203.0.113.10",
          "  Welcome to the NairaCloud cluster.",
        ]} />
        <p>Prefer to assemble it yourself? The page also shows the <strong>Address</strong> and <strong>SSH Port</strong> separately, so the command is simply <code className="font-mono">ssh root@&lt;address&gt; -p &lt;port&gt;</code>.</p>
        <h2>Two ways to authenticate</h2>
        <p>Whichever address you connect to, you sign in with either an <strong>SSH key</strong> or a <strong>root password</strong> -- the instance is created with one of them, and the instance page shows the matching credential.</p>
        <ul>
          <li><strong>SSH key</strong> -- your private key is used automatically (the default). See <em>Adding an SSH key</em> above.</li>
          <li><strong>Root password</strong> -- the page shows a <strong>Root Password</strong> you can copy. Log in the same way and paste it when prompted -- no key files needed. To switch a key-based instance to password auth, set one from the <strong>Console</strong> tab or over SSH.</li>
        </ul>
        <h2>Browser console</h2>
        <p>Every instance page has a built-in <strong>Console</strong> tab. It attaches to the running instance over a short-lived token, so you don't need your key handy -- useful when you're on a laptop that isn't yours. It refreshes automatically when the token expires. For a full, persistent shell, SSH is still the way to go.</p>
        <h2>Common problems</h2>
        <ul>
          <li><strong>Permission denied</strong> -- your private key is missing or locked, or you used the wrong one. Make sure you're running the connect line from the machine that holds this instance's key.</li>
          <li><strong>Connection refused</strong> -- two easy checks: the server is running, and you used the exact port from the dashboard.</li>
          <li><strong>Lost your private key?</strong> If your instance has a root password, use that. Otherwise we never store private keys, so a key-only instance can't be recovered. Delete it and create a fresh one -- it gets a new disk and a new SSH port.</li>
        </ul>
        <TryIt title="Connect for real, end to end">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Auto-generate a key under <strong>SSH Keys</strong> and download the private file.</li>
            <li className="pl-2">Deploy an instance with that key.</li>
            <li className="pl-2">From the instance page, copy the SSH command and run it. On first connect, type <span className="font-mono">yes</span> when asked to trust the host.</li>
            <li className="pl-2">No terminal handy? Open the <strong>Console</strong> tab on the instance page instead.</li>
          </ol>
          <TerminalPreview showLineNumbers lines={[
            "$ ssh root@203.0.113.10 -p 22003",
            "  Welcome to the NairaCloud cluster.",
            splash("uname -a"),
          ]} />
          <p>That welcome message means it worked. Now try <span className="font-mono">reboot</span> -- the machine restarts and your connection details stay the same.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "networking-firewall",
    title: "Networking & firewall",
    description: "Your public IP, the ports we open, per-instance firewall, and pointing a domain at your server.",
    related: ["creating-an-instance", "ssh-access", "api-reference", "capability-profiles"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Networking and firewall - ports, DNS, and SSH tunnels" />
        <h2>Network modes</h2>
        <p>Every instance gets a <strong>private IP</strong> (10.20.0.x) on the node's data network. The <strong>network mode</strong> (set by your plan) determines the public access:</p>
        <table>
          <thead>
            <tr><th>Mode</th><th>Public IP</th><th>SSH Access</th><th>Service Ports</th></tr>
          </thead>
          <tbody>
            <tr><td><code className="font-mono">routed</code></td><td>Dedicated IPv4 (e.g., <code className="font-mono">185.0.0.11</code>)</td><td><code className="font-mono">ssh root@185.0.0.11</code> (port 22)</td><td>Instance IP:80/443 directly</td></tr>
            <tr><td><code className="font-mono">shared</code></td><td>Host node IP (e.g., <code className="font-mono">102.89.13.22</code>)</td><td><code className="font-mono">ssh -p 22000 root@102.89.13.22</code></td><td>Host port DNAT (e.g., port 30081)</td></tr>
          </tbody>
        </table>
        <p><strong>Routed</strong> plans get a dedicated public IPv4 from the platform's IPAM pool. The node routes that IP to your instance's private IP. <strong>Shared</strong> plans use the host's public IP with host-port DNAT. Both modes keep your SSH port and service ports stable across rebuild/restart.</p>
        <h2>Per-instance firewall</h2>
        <p>Each instance gets its own iptables chain (<code className="font-mono">NAIRACLOUD-{">"}instanceId{"<"}</code>) in the host's FORWARD chain, scoped to the instance's public IP. Default policy:</p>
        <ul>
          <li>Allow SSH (TCP 22) inbound from anywhere</li>
          <li>Allow established/related return traffic</li>
          <li>Default-deny all other inbound</li>
          <li>Egress: SMTP (25), cloud metadata (169.254.169.254), control plane IP blocked</li>
        </ul>
        <p>Custom firewall rules are on the roadmap. Today, use an SSH tunnel for local preview:</p>
        <TerminalPreview showLineNumbers lines={["$ ssh -N root@185.0.0.11 -L 8080:localhost:80", "# then open http://localhost:8080 in your browser"]} />
        <h2>Egress restrictions (all plans)</h2>
        <ul>
          <li>Port 25 (SMTP) blocked -- use SendGrid, Postmark, or SES for email.</li>
          <li>Cloud metadata endpoint (169.254.169.254) blocked.</li>
          <li>Control plane IP blocked -- instance cannot reach platform APIs directly.</li>
          <li>Inter-instance traffic blocked (FORWARD DROP docker0→docker0).</li>
        </ul>
        <h2>Point a domain at your server</h2>
        <p>At your registrar, create an <strong>A record</strong> with your domain name and your server's public IPv4 address as the value.</p>
        <p><strong>Routed plans:</strong> Point at your instance's dedicated IP (e.g., <code className="font-mono">185.0.0.11</code>).</p>
        <p><strong>Shared plans:</strong> Point at the host node's IP (e.g., <code className="font-mono">102.89.13.22</code>).</p>
        <p>Changes usually apply within minutes to an hour.</p>
        <TryIt title="Put your domain on your server">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Fetch your instance's public address from its page in the dashboard.</li>
            <li className="pl-2">At your registrar, add an A record: name <code className="font-mono">example.com</code>, value <code className="font-mono">185.0.0.11</code>.</li>
          </ol>
          <TerminalPreview showLineNumbers lines={["$ ping example.com", "PING example.com (185.0.0.11) 56(84) bytes of data."]} />
          <p>Once it answers with your server's address, the internet can find it by name.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "billing-subscriptions",
    title: "Billing & subscriptions",
    description: "Naira pricing, Paystack cards, mid-month plan changes, and the grace window.",
    related: ["getting-started", "api-reference"],
    illustration: "/illustrations/billing-subscriptions.webp",
    body: (
      <>
        <Illustration src="/illustrations/billing-subscriptions.webp" alt="Billing and subscriptions - plans, payment methods, and invoices" />
        <h2>How you're charged</h2>
        <ul>
          <li>Prices are per server, per month, in naira. Currency conversion is the card network's problem, never yours.</li>
          <li>You're charged when provisioning starts; the card on file is billed via Paystack, or funds are drawn from your wallet.</li>
          <li>Move to a bigger or smaller plan any time. The change applies right away and your next invoice uses the new price -- there's no mid-cycle proration.</li>
        </ul>
        <h2>Subscriptions</h2>
        <p>Billing - Subscriptions lists one subscription per server. Change plans there; cancelling switches billing off at the end of the paid period.</p>
        <h2>If a payment fails</h2>
        <p>You get a three-day grace window. A banner appears on the dashboard, you update your card, and your servers keep running. After the window, servers suspend; nothing is deleted for another fourteen days.</p>
        <h2>Invoices</h2>
        <p>Every charge produces a naira invoice under Billing - Invoices, downloadable as a page you can print or save as PDF from your browser.</p>
        <TryIt title="Follow a real billing cycle">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Deploy a STARTER server (N3,500/mo) and watch the invoice arrive in your email.</li>
            <li className="pl-2">Ten days in, move up to BASIC (N7,000/mo). The change applies right away; the next invoice uses the new price. No partial refunds or charges -- the plan just changes at the next cycle.</li>
            <li className="pl-2">Delete the server and billing ends.</li>
          </ol>
          <TerminalPreview showLineNumbers language="text" title="invoice" lines={["Invoice NC-2026-00042", "STARTER -- my-site   N3,500.00", "Paid on 12 Jun 2026"]} />
          <p>Every step shows up in email and in Billing - Invoices, so you always know where your naira went.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "capability-profiles",
    title: "Capability profiles & security",
    description: "minimal, docker, full -- isolation levels, read-only rootfs, Docker-in-Docker, and when to use each.",
    related: ["creating-an-instance", "networking-firewall", "deploy-web-app", "deploy-api", "deploy-backend", "quarantine-appeals"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Capability profiles - isolation levels and security boundaries" />
        <h2>Every plan has a capability profile (<code className="font-mono">capSet</code>)</h2>
        <p>The <code className="font-mono">capSet</code> determines your instance's isolation level, what capabilities it has, and whether it can run Docker-in-Docker.</p>
        <table>
          <thead>
            <tr><th>Profile</th><th>Rootfs</th><th>AppArmor</th><th>no-new-privileges</th><th>Docker-in-Docker</th><th>Best for</th></tr>
          </thead>
          <tbody>
            <tr>
              <td><code className="font-mono">minimal</code></td>
              <td>Read-only</td>
              <td>Custom profile</td>
              <td>Yes</td>
              <td>No</td>
              <td>Untrusted workloads, CI runners, shared hosting</td>
            </tr>
            <tr>
              <td><code className="font-mono">docker</code></td>
              <td>Writable</td>
              <td>unconfined (seccomp)</td>
              <td>No</td>
              <td><strong>Yes</strong></td>
              <td>Apps, Docker Compose, DinD, build pipelines</td>
            </tr>
            <tr>
              <td><code className="font-mono">full</code></td>
              <td>Writable</td>
              <td>unconfined</td>
              <td>No</td>
              <td>Yes</td>
              <td>KVM, GPU, kernel modules, dedicated plans only</td>
            </tr>
          </tbody>
        </table>
        <h2>What each profile means</h2>
        <h3><code className="font-mono">minimal</code> — Maximum isolation</h3>
        <ul>
          <li>Root filesystem <strong>read-only</strong> -- persistent data must go in volumes or <code className="font-mono">/var/lib/docker</code></li>
          <li>Custom AppArmor profile blocks <code className="font-mono">/sys/** w</code>, <code className="font-mono">/proc/** w</code>, <code className="font-mono">/boot/** w</code>, mount/umount/ptrace/syslog</li>
          <li><code className="font-mono">no-new-privileges</code> -- prevents privilege escalation</li>
          <li>Baseline caps only (CHOWN, DAC_OVERRIDE, FOWNER, KILL, SETGID, SETUID, NET_BIND_SERVICE, NET_RAW, SYS_CHROOT, MKNOD, AUDIT_WRITE)</li>
          <li>No <code className="font-mono">CAP_SYS_ADMIN</code>, <code className="font-mono">CAP_NET_ADMIN</code>, <code className="font-mono">CAP_SYS_PTRACE</code>, <code className="font-mono">CAP_SETFCAP</code></li>
          <li>No Docker daemon access</li>
        </ul>
        <p><strong>Best for:</strong> Untrusted customer code, CI/CD runners, shared multi-tenant workloads.</p>
        <h3><code className="font-mono">docker</code> — Docker-in-Docker (default for app plans)</h3>
        <ul>
          <li>Full Docker daemon inside the instance (DinD)</li>
          <li><code className="font-mono">CAP_SYS_ADMIN</code> for nested mount/clone</li>
          <li><code className="font-mono">CAP_NET_ADMIN</code> for bridge/network management</li>
          <li><code className="font-mono">systempaths=unconfined</code> for session keyring access</li>
          <li><code className="font-mono">cgroupns=host</code> for cgroup v2 controller delegation</li>
          <li>Custom seccomp profile allows <code className="font-mono">keyctl</code>, <code className="font-mono">pivot_root</code> for nested runc</li>
        </ul>
        <p><strong>Best for:</strong> Application hosting, Docker Compose, CI/CD with Docker.</p>
        <h3><code className="font-mono">full</code> — Privileged (dedicated plans only)</h3>
        <ul>
          <li><code className="font-mono">--privileged</code> -- all capabilities</li>
          <li>Access to <code className="font-mono">/dev/kvm</code>, <code className="font-mono">/dev/dri</code>, <code className="font-mono">/dev/vfio</code> (if present on host)</li>
          <li>Kernel module loading</li>
        </ul>
        <p><strong>Best for:</strong> KVM/libvirt, GPU workloads, kernel development, single-tenant dedicated hardware.</p>
        <h2>Network security (all profiles)</h2>
        <table>
          <thead>
            <tr><th>Control</th><th>Implementation</th></tr>
          </thead>
          <tbody>
            <tr><td>Per-instance firewall</td><td>iptables chain <code className="font-mono">NAIRACLOUD-{">"}instanceId{"<"}</code> in FORWARD</td></tr>
            <tr><td>Egress deny</td><td>SMTP (25), metadata, control plane IP blocked</td></tr>
            <tr><td>Inter-instance isolation</td><td>FORWARD DROP docker0→docker0</td></tr>
            <tr><td>Routed IPs</td><td><code className="font-mono">ip route add {">"}pub{"<"}/32 via {">"}priv{"<"}</code> + per-instance chain</td></tr>
          </tbody>
        </table>
        <p>If the runtime monitor ever detects a breakout attempt, the node auto-suspends the instance. You get a 2-day window to appeal. See <a className="text-accent underline underline-offset-2" href="/docs/quarantine-appeals">Instance quarantines &amp; appeals</a>.</p>
        <h2>Disk isolation (all plans)</h2>
        <p>Each instance gets a dedicated ext4 disk image (sized to plan's storageGb), loop-mounted at <code className="font-mono">/var/lib/docker</code> inside the container. The instance sees only its allocated GB -- not the host's total disk.</p>
        <h2>Instance identity</h2>
        <ul>
          <li>Instance ID: non-enumerable <code className="font-mono">cuid</code></li>
          <li>Public IP: IPAM-allocated, stable across rebuild/migration</li>
          <li>Private IP: 10.20.0.x on node's data network</li>
          <li>SSH port: persisted across rebuild</li>
        </ul>
        <TryIt title="Check your instance's profile">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">SSH into your instance</li>
            <li className="pl-2">Run: <code className="font-mono">cat /run/nairacloud/credentials.conf</code></li>
          </ol>
          <TerminalPreview showLineNumbers lines={["NAIRACLOUD_CAP_SET=docker", "NAIRACLOUD_NETWORK_MODE=routed"]} />
        </TryIt>
      </>
    ),
  },
  {
    slug: "quarantine-appeals",
    title: "Instance quarantines & appeals",
    description: "Why an instance gets suspended, what a security quarantine is, your 2-day appeal window, and when a case is closed with no refunds.",
    related: ["capability-profiles", "billing-subscriptions", "creating-an-instance", "vps-monitoring"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Security quarantine - when an instance is suspended and how to appeal" />
        <h2>What a quarantine is</h2>
        <p>Every instance runs under a runtime security monitor that watches for attempts to break out of the container or do things a guest should never do. When the monitor detects a <strong>breakout attempt</strong> -- for example trying to escape the container, loading kernel modules, or touching host-only paths -- the node <strong>auto-contains</strong> the instance:</p>
        <ul>
          <li>The instance is stopped immediately so it can't cause harm.</li>
          <li>Its status flips to <code className="font-mono">SUSPENDED</code> in your dashboard.</li>
          <li>You get an email and an in-app notification with the reason and your appeal deadline.</li>
        </ul>
        <p>Quarantines only fire on real breakout signals from the runtime monitor. Normal egress filtering (for example SMTP on port 25 being blocked) is denied silently and does <strong>not</strong> suspend your instance.</p>
        <h2>Your appeal window (2 days)</h2>
        <p>Mistakes happen, and false positives get cleared. You have <strong>48 hours</strong> from the suspension notice to appeal:</p>
        <ol>
          <li className="pl-2">Reply to the suspension email you received, or open a support ticket quoting your instance hostname.</li>
          <li className="pl-2">Explain what your instance was doing. Legitimate workloads that tripped a false positive are reinstated quickly.</li>
        </ol>
        <p>While an appeal is in progress your data stays intact -- nothing is deleted.</p>
        <h2>If no appeal is received</h2>
        <p>If we hear nothing within the 2-day window, the case is <strong>closed and no refunds are issued</strong> for the suspended period.</p>
        <h2>How to avoid getting suspended</h2>
        <ul>
          <li>Keep your OS and containers patched and up to date.</li>
          <li>Don't run crypto-miners, open relays, or anything that probes other hosts.</li>
          <li>Don't modify kernel modules, disable the security monitor, or try to reach the host filesystem.</li>
          <li>Stick to the documented network modes -- egress filtering applies to every plan.</li>
        </ul>
        <TryIt title="Check your own instance">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Open your instance in the dashboard.</li>
            <li className="pl-2">If the status is <code className="font-mono">SUSPENDED</code>, open the notice for the reason and appeal deadline.</li>
            <li className="pl-2">Appeal before the deadline -- after that the case is closed with no refunds.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "api-reference",
    title: "API reference",
    description: "Script your cloud -- deploy, start, stop, rebuild, delete, all over HTTPS.",
    related: ["ssh-access", "networking-firewall", "billing-subscriptions"],
    illustration: "/illustrations/api-reference.webp",
    body: (
      <>
        <Illustration src="/illustrations/api-reference.webp" alt="API reference - client, gateway, and infrastructure" />
        <h2>Keys</h2>
        <p>Create API keys under <em>API & Keys</em>. The key is shown once, right at creation, and starts with <span className="font-mono">nc_live_</span> so you can spot it in logs. Keys currently have the same reach as the dashboard; scoped keys are on the roadmap.</p>
        <h2>Sending a request</h2>
        <p>Every endpoint lives under <span className="font-mono">https://api.nairacloud.xyz</span>. Send your key in the <span className="font-mono">Authorization</span> header:</p>
        <TerminalPreview showLineNumbers language="bash" lines={['$ curl -s https://api.nairacloud.xyz/v1/instances \\', '    -H "Authorization: Bearer nc_live_..."']} />
        <p>Every response is JSON. Successes have <span className="font-mono">success: true</span> and <span className="font-mono">data</span>. Errors are objects with <span className="font-mono">success: false</span>, a machine-readable <span className="font-mono">code</span> and a plain-English <span className="font-mono">message</span> inside <span className="font-mono">error</span>, plus a <span className="font-mono">requestId</span> you can quote to support.</p>
        <h2>Lifecycle</h2>
        <ul>
          <li><span className="font-mono">POST /v1/instances</span> -- deploy (plan, os, key, name).</li>
          <li><span className="font-mono">GET /v1/instances</span> -- list. Each server: id, name, status, ip, sshPort, plan.</li>
          <li><span className="font-mono">POST /v1/instances/:id/start | /stop | /rebuild</span> -- lifecycle. Rebuild keeps the same address and port.</li>
          <li><span className="font-mono">DELETE /v1/instances/:id</span> -- delete after confirmation.</li>
        </ul>
        <TryIt title="Drive a server from start to finish with curl">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Make a key under API & Keys, then deploy:</li>
          </ol>
          <TerminalPreview showLineNumbers lines={['$ curl -s https://api.nairacloud.xyz/v1/instances \\', '    -H "Authorization: Bearer nc_live_..." \\', '    -H "Content-Type: application/json" \\', '    -d \'{"plan":"starter","os":"ubuntu-24.04","sshKeyId":"key_...","hostname":"api-bot"}\'']} />
          <ol className="list-decimal space-y-1 pl-1" start={2}>
            <li className="pl-2">List your servers, reboot one, rebuild it (same IP!), then delete it:</li>
          </ol>
          <TerminalPreview showLineNumbers lines={['$ curl -s -X POST https://api.nairacloud.xyz/v1/instances/{">"}id{"<"}/rebuild \\', '    -H "Authorization: Bearer nc_live_..." \\', '    -d \'{"image":"ubuntu-24.04"}\'', '$ curl -s -X DELETE https://api.nairacloud.xyz/v1/instances/{">"}id{"<"} \\', '    -H "Authorization: Bearer nc_live_..."']} />
          <p>That is the whole loop -- deploy, use, destroy -- all scriptable.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "docker-caddy",
    title: "Docker & Caddy - reverse proxy superpowers",
    description: "Run multiple apps on one server with Docker Compose, Caddy auto-HTTPS, and structured error handling.",
    related: ["deploy-web-app", "deploy-api", "deploy-website", "caddy"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Docker and Caddy - containerized services with reverse proxy" />
        <h2>Why Docker + Caddy</h2>
        <p>Docker runs isolated services. Caddy handles TLS automatically.</p>
        <h2>Project structure</h2>
        <TerminalPreview showLineNumbers language="text" title="paths" lines={[
          "~/apps/api/docker-compose.yml",
          "~/apps/api/Caddyfile",
        ]} />
        <TryIt title="Deploy a Go API with Caddy">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">mkdir -p ~/apps/hello && cd ~/apps/hello</li>
            <li className="pl-2">Create docker-compose.yml and Caddyfile</li>
            <li className="pl-2">Run: docker compose up -d --build</li>
            <li className="pl-2">Add A record for api.yourdomain.xyz to your server IP</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-web-app",
    title: "Deploy a web app (frontend + backend)",
    description: "Run a full web app with Docker Compose, Caddy auto-HTTPS, and a domain in ~35 minutes.",
    related: ["docker-caddy", "creating-an-instance", "networking-firewall"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Web app deployment - frontend, backend, Caddy reverse proxy" />
        <h2>What you'll run</h2>
        <p>A Caddy reverse proxy (auto-TLS via Let's Encrypt) in front of your frontend and backend containers, plus a database -- all on one instance.</p>
        <h2>Before you start</h2>
        <ul>
          <li>An instance with ports 80 and 443 published (check your plan's service ports).</li>
          <li>A domain name pointed at your server's public IP via an A record.</li>
          <li>Your app and frontend images pushed to a registry.</li>
        </ul>
        <h2>Project structure</h2>
        <TerminalPreview showLineNumbers language="text" title="paths" lines={[
          "mkdir -p ~/apps/myapp",
          "~/apps/myapp/docker-compose.yml",
          "~/apps/myapp/Caddyfile",
        ]} />
        <h2>docker-compose.yml</h2>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  caddy:',
          '    image: caddy:2',
          '    restart: unless-stopped',
          '    ports: ["80:80", "443:443"]',
          '    volumes: ["./Caddyfile:/etc/caddy/Caddyfile", "caddy_data:/data"]',
          '    depends_on: [frontend, backend]',
          '  frontend:',
          '    image: ghcr.io/yourorg/frontend:latest',
          '    restart: unless-stopped',
          '  backend:',
          '    image: ghcr.io/yourorg/backend:latest',
          '    environment: { DATABASE_URL: "postgresql://user:pass@db:5432/app" }',
          '  db:',
          '    image: postgres:16-alpine',
          '    volumes: ["pg_data:/var/lib/postgresql/data"]',
          '    environment: { POSTGRES_DB: app, POSTGRES_USER: user, POSTGRES_PASSWORD: pass }',
          'volumes: { caddy_data: {}, pg_data: {} }',
        ]} />
        <h2>Caddyfile</h2>
        <TerminalPreview showLineNumbers language="text" lines={[
          'your-domain.com {',
          '    encode gzip',
          '    reverse_proxy frontend:3000',
          '    @api { reverse_proxy backend:3000 }',
          '}',
        ]} />
        <h2>Launch</h2>
        <TerminalPreview showLineNumbers lines={["$ cd ~/apps/myapp", "$ docker compose up -d --build"]} />
        <h2>Verify</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ curl -s http://127.0.0.1:3000/health",
          "$ curl -s https://your-domain.com/health",
        ]} />
        <TryIt title="Your web app in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, and run the commands above.</li>
            <li className="pl-2">Add an A record for <span className="font-mono">your-domain.com</span> pointing at your server IP.</li>
            <li className="pl-2">Open <span className="font-mono">https://your-domain.com</span> in your browser -- Caddy provisions TLS automatically.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-api",
    title: "Deploy an API service",
    description: "Run a single API container on a published port, with optional Caddy for custom domains.",
    related: ["deploy-web-app", "docker-caddy", "creating-an-instance"],
    illustration: "/illustrations/api-reference.webp",
    body: (
      <>
        <Illustration src="/illustrations/api-reference.webp" alt="API deployment - single container on a published port" />
        <h2>What you'll run</h2>
        <p>A single container exposing your API on a published port. Caddy is optional -- add it for a clean domain and TLS.</p>
        <h2>Plan requirements</h2>
        <p>Your plan needs a <code className="font-mono">portMapping</code> for your API port (e.g. <code className="font-mono">8080</code>, <code className="font-mono">3000</code>, or <code className="font-mono">80</code>). The dashboard shows your allocated host port in the instance details.</p>
        <h2>Option A -- single container</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d \\",
          "    --name my-api \\",
          "    --restart unless-stopped \\",
          "    -p 8080:8080 \\",
          "    -e DATABASE_URL=postgresql://user:pass@db:5432/app \\",
          "    -e NODE_ENV=production \\",
          "    ghcr.io/yourorg/your-api:latest",
        ]} />
        <h2>Option B -- compose with database</h2>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  api:',
          '    image: ghcr.io/yourorg/your-api:latest',
          '    restart: unless-stopped',
          '    ports: ["8080:8080"]',
          '    environment: { DATABASE_URL: "postgresql://user:pass@db:5432/app" }',
          '  db:',
          '    image: postgres:16-alpine',
          '    volumes: ["pg_data:/var/lib/postgresql/data"]',
          '    environment: { POSTGRES_DB: app, POSTGRES_USER: user, POSTGRES_PASSWORD: pass }',
          'volumes: { pg_data: {} }',
        ]} />
        <TerminalPreview showLineNumbers lines={["$ docker compose up -d"]} />
        <h2>Verify</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ # Inside the instance:",
          "$ curl -s http://127.0.0.1:8080/health",
          "$ # From your laptop (using the host port from the dashboard):",
          "$ curl -s http://<your-server-ip>:<host-port>/health",
        ]} />
        <TryIt title="Deploy your API in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, and deploy your container on the published port.</li>
            <li className="pl-2">Curl the API from your laptop using the host IP and host port shown in the dashboard.</li>
            <li className="pl-2">Add a Caddy reverse proxy on port 80/443 and point your domain at the server for a clean URL.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-backend",
    title: "Deploy a backend worker service",
    description: "Run a non-HTTP background service (worker, queue consumer, cron) with Docker and cron.",
    related: ["deploy-api", "deploy-web-app", "vps-monitoring"],
    illustration: "/illustrations/instant-boot.webp",
    body: (
      <>
        <Illustration src="/illustrations/instant-boot.webp" alt="Backend worker deployment - background service with cron and Redis" />
        <h2>What you'll run</h2>
        <p>A long-running background service (worker, queue consumer, or scheduled job) that does not need a public port. Docker-in-Docker is available on the instance for isolation.</p>
        <h2>Option A -- background worker</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d \\",
          "    --name worker \\",
          "    --restart unless-stopped \\",
          "    -e REDIS_URL=redis://redis:6379 \\",
          "    -e DATABASE_URL=postgresql://user:pass@db:5432/app \\",
          "    ghcr.io/yourorg/your-worker:latest",
        ]} />
        <h2>Option B -- compose with dependencies</h2>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  worker:',
          '    image: ghcr.io/yourorg/your-worker:latest',
          '    restart: unless-stopped',
          '    depends_on: [redis, db]',
          '    environment: { REDIS_URL: "redis://redis:6379", DATABASE_URL: "postgresql://user:pass@db:5432/app" }',
          '  redis:',
          '    image: redis:7-alpine',
          '  db:',
          '    image: postgres:16-alpine',
          '    volumes: ["pg_data:/var/lib/postgresql/data"]',
          '    environment: { POSTGRES_DB: app, POSTGRES_USER: user, POSTGRES_PASSWORD: pass }',
          'volumes: { pg_data: {} }',
        ]} />
        <TerminalPreview showLineNumbers lines={["$ docker compose up -d"]} />
        <h2>Scheduled tasks (cron)</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ # Run a one-off migration",
          "$ docker exec worker python manage.py migrate",
          "$ # Add a cron job",
          "$ crontab -e",
          "0 * * * * docker exec worker python manage.py cleanup",
        ]} />
        <h2>Verify</h2>
        <TerminalPreview showLineNumbers lines={["$ docker ps", "$ docker logs -f worker"]} />
         <TryIt title="Your worker in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance and SSH in.</li>
            <li className="pl-2">Deploy your worker with <span className="font-mono">docker compose up -d</span>.</li>
            <li className="pl-2">Check logs with <span className="font-mono">docker logs -f worker</span>.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-websocket",
    title: "Deploy a WebSocket service",
    description: "Run a real-time WebSocket server behind Caddy with auto-TLS and WSS.",
    related: ["deploy-api", "deploy-web-app", "caddy"],
    illustration: "/illustrations/instant-boot.webp",
    body: (
      <>
        <Illustration src="/illustrations/instant-boot.webp" alt="WebSocket deployment - real-time WebSocket server with Caddy" />
        <h2>What you'll run</h2>
        <p>A WebSocket server container behind Caddy for WSS (WebSocket Secure) TLS termination. You need ports 80 and 443 published.</p>
        <h2>docker-compose.yml</h2>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  caddy:',
          '    image: caddy:2',
          '    ports: ["80:80", "443:443"]',
          '    volumes: ["./Caddyfile:/etc/caddy/Caddyfile", "caddy_data:/data"]',
          '    depends_on: [ws]',
          '  ws:',
          '    image: ghcr.io/yourorg/ws-server:latest',
          '    restart: unless-stopped',
          '    ports: ["8080:8080"]',
          '    environment: { REDIS_URL: "redis://redis:6379" }',
          '  redis:',
          '    image: redis:7-alpine',
          '    volumes: ["redis_data:/data"]',
          'volumes: { caddy_data: {}, redis_data: {} }',
        ]} />
        <h2>Caddyfile (WSS)</h2>
        <TerminalPreview showLineNumbers language="text" lines={[
          'ws.your-domain.com {',
          '    reverse_proxy ws:8080 {',
          '        transport http {',
          '            response_header Connection ""',
          '        }',
          '    },',
          '}',
        ]} />
        <h2>Launch & verify</h2>
        <TerminalPreview showLineNumbers lines={["$ docker compose up -d", "$ curl -sI https://ws.your-domain.com"]} />
        <TryIt title="WebSocket server in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance with ports 80/443, SSH in.</li>
            <li className="pl-2">Create the compose file and Caddyfile above.</li>
            <li className="pl-2">Run <span className="font-mono">docker compose up -d</span> and point your domain at the server IP.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-website",
    title: "Deploy a static website",
    description: "Serve HTML/CSS/JS files with Caddy auto-HTTPS -- the fastest deploy on NairaCloud.",
    related: ["deploy-web-app", "caddy", "creating-an-instance"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Website deployment - static files served by Caddy" />
        <h2>What you'll run</h2>
        <p>Your built site files (from Next.js, Vite, Hugo, etc.) served by Caddy with automatic HTTPS. No backend, no database -- just files.</p>
        <h2>Upload your files</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ # From your local machine:",
          "$ scp -P <sshPort> -r ./dist/* root@<ip>:/root/site/",
        ]} />
        <h2>Run Caddy (Docker)</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d \\",
          "    --name caddy \\",
          "    --restart unless-stopped \\",
          "    -p 80:80 -p 443:443 \\",
          "    -v /root/site:/usr/share/caddy \\",
          "    -v /root/Caddyfile:/etc/caddy/Caddyfile \\",
          "    -v caddy_data:/data \\",
          "    caddy:2",
        ]} />
        <h2>Caddyfile</h2>
        <TerminalPreview showLineNumbers language="text" lines={[
          'your-domain.com {',
          '    file_server',
          '    encode gzip',
          '}',
        ]} />
        <h2>SPA fallback (for React/Vue/Svelte)</h2>
        <TerminalPreview showLineNumbers language="text" lines={["your-domain.com {", "    file_server", "    try_files {path} /index.html", "}"]} />
        <h2>Verify</h2>
        <TerminalPreview showLineNumbers lines={["$ curl -sI https://your-domain.com", "$ curl -s https://your-domain.com | head -1"]} />
        <TryIt title="Live website in under 10 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, upload your built files.</li>
            <li className="pl-2">Start Caddy with the commands above.</li>
            <li className="pl-2">Add an A record for your domain and wait for TLS.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "caddy",
    title: "Caddy reverse proxy guide",
    description: "Full reference for Caddyfiles, TLS, load balancing, WebSocket, and troubleshooting.",
    related: ["deploy-web-app", "deploy-api", "deploy-websocket", "deploy-website"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Caddy reverse proxy - automatic TLS and load balancing" />
        <h2>Why Caddy</h2>
        <p>Caddy provides automatic HTTPS (Let's Encrypt), HTTP/2, gzip compression, WebSocket support, and load balancing -- all with a simple config file. No more struggling with nginx.conf syntax.</p>
        <h2>Quick start</h2>
        <TerminalPreview showLineNumbers lines={["$ docker run -d \\", "    --name caddy \\", "    --restart unless-stopped \\", "    -p 80:80 -p 443:443 \\", "    -v /root/Caddyfile:/etc/caddy/Caddyfile \\", "    -v caddy_data:/data \\", "    caddy:2"]} />
        <TerminalPreview showLineNumbers language="text" title="Caddyfile" lines={["your-domain.com {", "    file_server", "    encode gzip", "}"]} />
        <h2>Common patterns</h2>
        <h3>Reverse proxy</h3>
        <TerminalPreview showLineNumbers language="text" lines={["api.your-domain.com {", "    reverse_proxy backend:3000", "}"]} />
        <h3>Static site with SPA fallback</h3>
        <TerminalPreview showLineNumbers language="text" lines={["your-domain.com {", "    file_server", "    try_files {path} /index.html", "}"]} />
        <h3>WebSocket (WSS)</h3>
        <TerminalPreview showLineNumbers language="text" lines={["ws.your-domain.com {", "    reverse_proxy ws:8080 {", "        transport http {", "            response_header Connection \"\"", "        }", "    }", "}"]} />
        <h3>Load balancing</h3>
        <TerminalPreview showLineNumbers language="text" lines={["your-domain.com {", "    reverse_proxy {", "        to backend1:3000 backend2:3000", "        health_path /health", "        health_interval 5s", "    }", "}"]} />
        <h2>TLS-ALPN (when port 80 is unavailable)</h2>
        <TerminalPreview showLineNumbers language="text" lines={["your-domain.com {", "    reverse_proxy backend:3000", "    tls you@example.com  # TLS-ALPN challenge on 443", "}"]} />
        <h2>Troubleshooting</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker logs caddy                     # check for TLS/ACME errors",
          "$ caddy fmt --overwrite Caddyfile      # validate syntax",
          "$ curl -sI https://your-domain.com     # verify HTTPS works",
        ]} />
        <TryIt title="Caddy is serving your site">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Start Caddy with the quick-start Caddyfile.</li>
            <li className="pl-2">Add an A record for your domain.</li>
            <li className="pl-2">Run <span className="font-mono">curl -sI https://your-domain.com</span> -- you should see HTTP/2 200 with a valid cert.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "vps-monitoring",
    title: "VPS monitoring - htop, logs, and staying ahead of trouble",
    description: "Keep your server healthy with htop, journalctl, Docker stats, and simple alerting.",
    related: ["ssh-access", "docker-caddy", "creating-an-instance"],
    illustration: "/illustrations/instant-boot.webp",
    body: (
      <>
        <Illustration src="/illustrations/instant-boot.webp" alt="VPS monitoring - htop, logs, docker stats, and alerts" />
        <h2>Check system health</h2>
        <ol>
          <li>Run htop to see CPU and memory</li>
          <li>Run df -h to check disk space</li>
          <li>Run docker ps to verify containers</li>
        </ol>
        <TryIt title="Quick health check">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">apt update && apt install -y htop</li>
            <li className="pl-2">Run htop</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "get-set-up",
    title: "Get set up",
    description: "From login to running your first service -- login, SSH key, instance, connect, deploy.",
    related: ["getting-started", "ssh-access", "creating-an-instance", "deploy-web-app", "deploy-api"],
    illustration: "/illustrations/getting-started.webp",
    body: (
      <>
        <Illustration src="/illustrations/getting-started.webp" alt="Get set up - from login to running services" />
        <h2>What you'll do</h2>
        <p>Log in, add an SSH key, deploy your first instance, connect to it, and run a service. Most of this takes under ten minutes.</p>

        <h2>Step 1 — Log in</h2>
        <p>Go to the dashboard and log in with your NairaCloud account. If you don't have an account yet, sign up first. Once logged in you'll see the dashboard with your instances, billing, and settings.</p>
        <TryIt title="Log in now">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Open the dashboard.</li>
            <li className="pl-2">Enter your email and password.</li>
            <li className="pl-2">You land on the dashboard -- this is your control centre.</li>
          </ol>
        </TryIt>

        <h2>Step 2 — Add an SSH key</h2>
        <p>Every instance is accessed over SSH. You need an SSH key pair: a public half (we store it) and a private half (never leaves your machine).</p>
        <p>Go to <strong>SSH Keys</strong> in the dashboard and choose <strong>Auto-generate</strong>. Download the private key immediately -- we never store it.</p>

        <p>If you prefer to generate your own key locally, use one of these:</p>

        <details>
          <summary><strong>macOS / Linux</strong> — built-in terminal</summary>
          <TerminalPreview showLineNumbers lines={[
            "# Generate a new key (press Enter for all defaults)",
            "$ ssh-keygen -t ed25519 -C you@nairacloud",
            "# Your public key:",
            "$ cat ~/.ssh/id_ed25519.pub",
            "ssh-ed25519 AAAAC3NzaC1lZD... you@nairacloud",
          ]} />
        </details>

        <details>
          <summary><strong>Windows</strong> — PowerShell</summary>
          <TerminalPreview showLineNumbers lines={[
            "# Generate a new key (press Enter for all defaults)",
            "> ssh-keygen -t ed25519 -C you@nairacloud",
            "# Your public key:",
            "$ cat ~/.ssh/id_ed25519.pub",
            "ssh-ed25519 AAAAC3NzaC1lZD... you@nairacloud",
            "",
            "# Private key lives at: %USERPROFILE%\\.ssh\\id_ed25519",
          ]} />
        </details>

        <p>Upload your public key (<span className="font-mono">id_ed25519.pub</span>) under <strong>SSH Keys</strong> in the dashboard, or just click <strong>Auto-generate</strong> to create one in the browser.</p>
        <TryIt title="Add your first key">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Go to <strong>SSH Keys</strong> in the dashboard.</li>
            <li className="pl-2">Click <strong>Auto-generate</strong>.</li>
            <li className="pl-2">Download the private key and keep it safe.</li>
          </ol>
        </TryIt>

        <h2>Step 3 -- Deploy your first instance</h2>
        <p>Go to the dashboard and click <strong>Deploy Instance</strong>. Choose:</p>
        <ul>
          <li><strong>Plan</strong> -- STARTER for websites and small apps, BASIC for bots, STANDARD for production.</li>
          <li><strong>OS</strong> -- Ubuntu 22.04, Ubuntu 24.04, or Debian 12.</li>
          <li><strong>SSH key</strong> -- pick the key you just added.</li>
          <li><strong>Hostname</strong> -- lowercase letters, numbers, hyphens (e.g., <code className="font-mono">my-server</code>).</li>
        </ul>
        <p>Click <strong>Deploy</strong> and wait for the instance to move from <code className="font-mono">Creating</code> to <code className="font-mono">Running</code>. That takes a minute or two.</p>
        <TryIt title="Deploy your first instance">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Dashboard → <strong>Deploy Instance</strong>.</li>
            <li className="pl-2">Pick plan, OS, your SSH key, and a hostname.</li>
            <li className="pl-2">Click <strong>Deploy</strong> and watch it become <code className="font-mono">Running</code>.</li>
          </ol>
        </TryIt>

        <h2>Step 4 -- Connect via SSH</h2>
        <p>Open your instance's page. Copy the <strong>SSH Command</strong> shown there -- it already has the correct address and port.</p>
        <TerminalPreview showLineNumbers lines={[
          "$ ssh root@62.171.155.107 -p 22001",
          "  Host:             your-instance",
          "  Users on node:    2",
          "  Public IPv4:      62.171.155.107",
          "  Welcome to the NairaCloud cluster.",
        ]} />

        <details>
          <summary><strong>macOS / Linux</strong> — terminal</summary>
          <TerminalPreview showLineNumbers lines={[
            "$ ssh root@62.171.155.107 -p 22001",
            "# Type 'yes' when asked to trust the host",
            "  Welcome to the NairaCloud cluster.",
          ]} />
        </details>

        <details>
          <summary><strong>Windows</strong> — PowerShell</summary>
          <TerminalPreview showLineNumbers lines={[
            "> ssh root@62.171.155.107 -p 22001",
            "# Type 'yes' when asked to trust the host",
            "  Welcome to the NairaCloud cluster.",
            "",
            "# Or use PuTTY: Host = 62.171.155.107, Port = 22001",
          ]} />
        </details>

        <p>Type <code className="font-mono">yes</code> when asked to trust the host, and you're in.</p>
        <TryIt title="Connect to your instance">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Open your instance's page in the dashboard.</li>
            <li className="pl-2">Copy the <strong>SSH Command</strong>.</li>
            <li className="pl-2">Run it from your terminal:</li>
          </ol>
          <TerminalPreview showLineNumbers lines={["$ ssh root@<your-ip> -p <your-port>"]} />
        </TryIt>

        <h2>Step 5 -- Set up a service</h2>
        <p>Your instance is running and reachable. Now run something on it. The fastest way is Docker Compose:</p>
        <TerminalPreview showLineNumbers lines={[
          "$ # On your instance:",
          "$ docker run -d --name nginx --restart unless-stopped -p 8080:80 nginx:alpine",
          "$ curl http://127.0.0.1:8080",
        ]} />
        <p>That's your first service. To make it reachable from the internet, check which port your plan exposes (see your instance's <strong>Published ports</strong>) and point your domain at the instance IP.</p>
        <TryIt title="Run your first service">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">SSH into your instance.</li>
            <li className="pl-2">Run: <code className="font-mono">docker run -d --name nginx -p 8080:80 nginx:alpine</code></li>
            <li className="pl-2">Test it: <code className="font-mono">curl http://127.0.0.1:8080</code></li>
          </ol>
        </TryIt>

        <h2>Next steps</h2>
        <ul>
          <li><a className="text-accent underline underline-offset-2" href="/docs/deploy-web-app">Deploy a web app</a> -- full frontend + backend with Caddy.</li>
          <li><a className="text-accent underline underline-offset-2" href="/docs/deploy-api">Deploy an API</a> -- single container on a published port.</li>
          <li><a className="text-accent underline underline-offset-2" href="/docs/ssh-access">SSH access deep dive</a> -- keys, fingerprints, troubleshooting.</li>
          <li><a className="text-accent underline underline-offset-2" href="/docs/vps-monitoring">Monitor your server</a> -- htop, logs, Docker stats.</li>
        </ul>
      </>
    ),
  },
];
