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
          <li>Every instance shares its node&apos;s public IPv4 and gets a unique SSH port, so root access works immediately.</li>
          <li>Every instance gets HTTPS sites routed by hostname. One instance can host several apps (up to 10 sites); many instances share one node without fighting for ports 80/443.</li>
          <li>Every site gets a NairaCloud address. The default <code className="font-mono">web</code> site uses the bare instance name, for example <code className="font-mono">https://my-site.nairacloud.xyz</code>; other sites get a label, for example <code className="font-mono">https://api-my-site.nairacloud.xyz</code>. If the NairaCloud address is not resolving in your network yet, use the sslip alias shown on the same site card.</li>
          <li><strong>Capability profiles:</strong> <code className="font-mono">minimal</code> (max isolation, read-only rootfs), <code className="font-mono">docker</code> (clusters, default for apps), <code className="font-mono">full</code> (privileged, dedicated plans only).</li>
          <li>You pay per server, per month, in naira. A plan change takes effect immediately; your next invoice uses the new price.</li>
        </ul>
        <h2>Create your account</h2>
        <p>Sign up at <span className="font-mono">/signup</span> to create your account and deploy your first server. Already have an account? <a href="/login">Log in</a>.</p>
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
            <li className="pl-2">Put a page on port 8080:</li>
          </ol>
          <TerminalPreview showLineNumbers lines={[
            "$ mkdir -p ~/site && echo '<h1>Hello from NairaCloud</h1>' > ~/site/index.html",
            "$ cd ~/site && python3 -m http.server 8080 --bind 0.0.0.0",
          ]} />
          <p>
            In the dashboard, open <strong>Networking → Sites</strong>, set the <span className="font-mono">web</span>{" "}
            site origin to <span className="font-mono">8080</span> (or add a new site label), and open the NairaCloud
            URL shown on the card. If <span className="font-mono">.nairacloud.xyz</span> is not resolving yet, use the
            sslip alias next to it. You do not need your own domain or a published port.
          </p>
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
        <p>On the Sign up page, enter your email and a password. A verification link arrives in your inbox. Click it and the account is ready -- email verification protects your account from unauthorized use.</p>
        <h2>Logging in</h2>
        <p>On the login page, enter the same email and password. You stay signed in with a secure session cookie shared across the site: the dashboard, docs, and marketing pages all see the same login. Open docs while you are in the dashboard and the header shows your account instead of Login.</p>
        <h2>Your session</h2>
        <ul>
          <li>The same cookies work on <span className="font-mono">www.nairacloud.xyz</span> for both <strong>Dashboard</strong> and <strong>Docs</strong>.</li>
          <li>The access cookie lasts about 15 minutes and refreshes automatically while you use the app.</li>
          <li>If a request is denied because the session expired, the app retries with a refresh behind the scenes -- you will usually not notice anything.</li>
          <li>Use the account menu (avatar) to open Account settings, jump to the dashboard, or sign out on that device.</li>
        </ul>
        <h2>Account settings</h2>
        <p>Open <a href="/dashboard/settings">Dashboard → Settings</a> to update your profile and preferences, or manage security options such as password and MFA from the same area.</p>
        <h2>API keys</h2>
        <p>Under <strong>API & Keys</strong> you can create a key for scripts and automation. It starts with <span className="font-mono">nc_live_</span> and is shown once at creation -- copy it to a password manager or CI secret, because it is not shown again. Keys currently have the same reach as the dashboard: provision, start, stop, rebuild, and delete instances.</p>
        <h2>SSH keys</h2>
        <p>Before you provision, add an SSH key under <strong>SSH Keys</strong>. You can auto-generate a keypair in your browser, or paste in an existing <span className="font-mono">.pub</span> key. We only store the public half; the private half never leaves your machine, so if you lose it there is no recovery -- download the private file once and keep it safe.</p>
        <h2>Logging in to your instance</h2>
        <p>After your instance is ready, open its page and copy the connect line -- it includes the exact port, which never changes for that server. Run it from the machine that holds the private key:</p>
        <TerminalPreview showLineNumbers lines={[
          "$ ssh root@203.0.113.10 -p 22000",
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
          <li><strong>Plan</strong> -- STARTER for websites, BASIC for bots and backends, STANDARD for production, PRO for heavy loads. Each plan has a <strong>capability profile</strong> (<code className="font-mono">minimal</code>, <code className="font-mono">docker</code>, or <code className="font-mono">full</code>).</li>
          <li><strong>Operating system</strong> -- Ubuntu 24.04, Ubuntu 22.04, or Debian 12.</li>
          <li><strong>SSH key</strong> -- pick an existing key, let us generate one, or paste your own. Keep the private half safe; we never store it.</li>
          <li><strong>Name</strong> -- lowercase letters, digits, and hyphens only, starting with a letter, 3-24 characters. This is how you'll spot it in the dashboard.</li>
          <li><strong>Review</strong> -- spec, price, and total due, shown one last time. Confirm and provisioning begins.</li>
        </ol>
        <h2>Capability profiles (<code className="font-mono">capSet</code>)</h2>
        <table>
          <thead>
            <tr><th>Profile</th><th>Rootfs</th><th>Clusters</th><th>Best for</th></tr>
          </thead>
          <tbody>
            <tr><td><code className="font-mono">minimal</code></td><td>Read-only</td><td>No</td><td>Untrusted workloads, CI, shared hosting</td></tr>
            <tr><td><code className="font-mono">docker</code></td><td>Writable</td><td><strong>Yes</strong></td><td>Apps, Docker Compose, clusters (default)</td></tr>
            <tr><td><code className="font-mono">full</code></td><td>Writable</td><td>Yes</td><td>KVM, GPU, dedicated plans only</td></tr>
          </tbody>
        </table>
        <h2>Networking</h2>
        <p>
          Instances share the node&apos;s public IPv4. SSH is exposed on a unique host port, and websites are routed
          by hostname through the node edge on ports 80/443. You can host many instances -- and many different sites
          -- on one node without them competing for a port.
        </p>
        <table>
          <thead>
            <tr><th>Access</th><th>Address</th><th>How it works</th></tr>
          </thead>
          <tbody>
            <tr><td>SSH</td><td><code className="font-mono">ssh -p &lt;sshPort&gt; root@&lt;node-ip&gt;</code></td><td>Unique host port mapped to guest port 22</td></tr>
            <tr><td>Website</td><td><code className="font-mono">https://&lt;hostname&gt;.nairacloud.xyz</code> for the default site; <code className="font-mono">https://&lt;label&gt;-&lt;hostname&gt;.nairacloud.xyz</code> for additional sites</td><td>The default label is <code className="font-mono">web</code>, so it uses the bare instance name. The sslip alias on the same site card works if the NairaCloud address is not resolving yet</td></tr>
            <tr><td>Raw TCP</td><td><code className="font-mono">tcp://&lt;node-ip&gt;:&lt;host-port&gt;</code></td><td>Publish a port for databases, games, MQTT, or other non-HTTP services. The platform allocates the public port, starting at 23000</td></tr>
            <tr><td>Custom domain</td><td><code className="font-mono">https://your-domain.com</code></td><td>Point an A record at the node IP and attach it to a site in Networking</td></tr>
          </tbody>
        </table>
        <h2>Shared vs dedicated (1 GB tier)</h2>
        <p>
          The 1 GB STARTER tier ships two ways. <strong>Shared</strong> is the default, cheapest option:
          your instance shares the node&rsquo;s public IPv4, SSH lands on a unique allocated host port, and
          websites are routed by hostname through the node edge.           <strong>Dedicated</strong> upgrades the
          same 1 GB of RAM to single-tenant isolation: you get your own routed public IPv4, SSH on port 22,
          and the privileged capability profile (writable rootfs, clusters, KVM/GPU). Disk and RAM
          caps are identical on both; only the network identity and isolation differ.
        </p>
        <table>
          <thead>
            <tr><th></th><th>Shared (STARTER)</th><th>Dedicated (STARTER DEDICATED)</th></tr>
          </thead>
          <tbody>
            <tr><td>RAM</td><td>1 GB</td><td>1 GB</td></tr>
            <tr><td>vCPU</td><td>1 core</td><td>1 core</td></tr>
            <tr><td>Storage</td><td>20 GB NVMe</td><td>20 GB NVMe</td></tr>
            <tr><td>Public IP</td><td>Node&rsquo;s IPv4, shared with other instances</td><td>Your own routed public IPv4</td></tr>
            <tr><td>SSH</td><td>Unique host port on the node IP</td><td>Port 22 directly on your IP</td></tr>
            <tr><td>Websites</td><td>Hostname-routed via the node edge</td><td>Direct on your IP (80/443)</td></tr>
            <tr><td>Capability</td><td><code className="font-mono">minimal</code> (read-only rootfs, no clusters)</td><td><code className="font-mono">full</code> (privileged, clusters, KVM/GPU)</td></tr>
            <tr><td>Isolation</td><td>Multi-tenant host</td><td>Single-tenant, privileged allowed</td></tr>
          </tbody>
        </table>
        <h2>What provisioning means</h2>
        <p>We grab hardware, write the disk, boot the system, and open the network. The wizard plays a live checklist; most servers are reachable within a couple of minutes. You get:</p>
        <ul>
          <li>A public SSH endpoint on the node IP and a public HTTPS website URL.</li>
          <li>Root access with your key.</li>
          <li>SSD storage from 10GB on FREE up to 100GB on PRO, depending on plan.</li>
          <li>Per-instance ext4 disk image (isolated, sized to plan).</li>
        </ul>
        <h2>Start, stop, rebuild, delete</h2>
        <ul>
          <li><strong>Stop</strong> -- turns the machine off cleanly. Your files are kept; billing continues until you delete the server.</li>
          <li><strong>Start</strong> -- turns it back on. Same port, same files.</li>
          {/* <li><strong>Rebuild</strong> -- wipes the disk and installs the system again. Your <strong>connection stays the same</strong> -- same public address, same SSH port, same key. You can also switch the image or marketplace app (or reset to an empty OS) from the rebuild dialog in instance settings.</li> */}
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
          <TerminalPreview showLineNumbers lines={["$ ssh root@203.0.113.10 -p 22000", splash("whoami"), "root"]} />
          <p>You are now inside your own server. The instance page also shows an HTTPS URL; set its origin port to whatever your site listens on and it is live. Type <span className="font-mono">exit</span> to close SSH -- the server stays running without you.</p>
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
        <p>SSH is the safe way to get into your server from your laptop. The default is a <em>key</em> -- a pair of files: one public (yours to share, we keep it) and one private (never leaves your machine). Password login is available as an explicit opt-in, not the default. Your root password is never written to the instance filesystem.</p>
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
          "  Public IPv4:      203.0.113.10",
          "  Welcome to the NairaCloud cluster.",
        ]} />
        <p>Prefer to assemble it yourself? The page also shows the <strong>Address</strong> and <strong>SSH Port</strong> separately, so the command is simply <code className="font-mono">ssh root@&lt;address&gt; -p &lt;port&gt;</code>.</p>
        <h2>Two ways to authenticate</h2>
        <p>Instances are created with <strong>SSH-key authentication by default</strong>. Password authentication is an explicit choice at deploy time. The instance page shows only the credential method you selected.</p>
        <ul>
          <li><strong>SSH key (default)</strong> -- your private key is used automatically. See <em>Adding an SSH key</em> above. We store only the public half.</li>
          <li><strong>Root password (opt-in)</strong> -- if you chose password auth, the page shows a <strong>Root Password</strong> once. Log in with it and change it inside the instance. The password is held by the control plane, not written to the guest filesystem.</li>
        </ul>
        <p>To move from password auth to keys, add your public key under <strong>SSH Keys</strong> and append it to <span className="font-mono">/root/.ssh/authorized_keys</span> inside the instance. Then disable password login in <span className="font-mono">/etc/ssh/sshd_config</span> when you are ready.</p>
        <h2>Browser console</h2>
        <p>Every instance page has a built-in <strong>Console</strong> tab. It attaches to the running instance over a short-lived token, so you don't need your key handy -- useful when you're on a laptop that isn't yours. It refreshes automatically when the token expires. For a full, persistent shell, SSH is still the way to go.</p>
        <h2>Common problems</h2>
        <ul>
          <li><strong>Permission denied</strong> -- your private key is missing or locked, or you used the wrong one. Make sure you're running the connect line from the machine that holds this instance's key.</li>
          <li><strong>Connection refused</strong> -- two easy checks: the server is running, and you used the exact port from the dashboard.</li>
          <li><strong>Lost your private key?</strong> If your instance has a root password, use that. If it is key-only, use the browser <strong>Console</strong> tab if it is available for your plan, or contact support for recovery. We never store private keys, so a rebuild or a new instance may be the only route if recovery is not possible.</li>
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
    description: "How to reach your instance, publish a site, attach a domain, and open a TCP port.",
    related: ["creating-an-instance", "ssh-access", "custom-domains", "tcp-ports", "platform-limits"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Networking - addresses, sites, domains, and TCP ports" />
        <h2>Your addresses</h2>
        <p>
          Your instance is reached through the public IP and SSH port shown in <strong>Networking</strong>. Several
          instances can share the same IP; the port and hostname keep your traffic separate.
        </p>
        <p className="text-sm text-text-muted">
          Examples below use <code className="font-mono">203.0.113.10</code>, a reserved documentation address. Use
          the IP and port shown in your dashboard.
        </p>
        <table>
          <thead>
            <tr><th>Access</th><th>Address</th><th>What to use it for</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>SSH</strong></td><td><code className="font-mono">ssh -p 22000 root@203.0.113.10</code></td><td>Terminal access. The port stays the same across restarts and rebuilds.</td></tr>
            <tr><td><strong>Website</strong></td><td><code className="font-mono">https://my-site.nairacloud.xyz</code></td><td>The default site&apos;s NairaCloud address. If it is not resolving yet, use the sslip alias on the site card.</td></tr>
            <tr><td><strong>Custom domain</strong></td><td><code className="font-mono">https://your-domain.com</code></td><td>Your own hostname, after you point DNS at the IP and attach it to a site.</td></tr>
            <tr><td><strong>Raw TCP</strong></td><td><code className="font-mono">tcp://203.0.113.10:23001</code></td><td>Databases, game servers, MQTT, and other non-HTTP services.</td></tr>
          </tbody>
        </table>
        <p>
          Use the exact website URL or an attached domain. The bare IP and unknown hostnames return <strong>404</strong>.
        </p>

        <h2>Sites</h2>
        <p>
          A site connects a public hostname to a port inside your instance. Every instance starts with one site:
          <strong>web</strong> on port <strong>80</strong>.
        </p>
        <ul>
          <li>Add a site for each HTTP app, for example <strong>api</strong> on port <strong>3000</strong>.</li>
          <li>You can have up to 10 sites per instance.</li>
          <li>Use lowercase letters, digits, and dashes for the label.</li>
          <li>If your app listens on another port, change the site&apos;s origin port in the Networking tab.</li>
          <li>A hostname can belong to only one site.</li>
        </ul>

        <h2>Custom domains</h2>
        <p>
          Point an <strong>A record</strong> at your instance&apos;s public IP, then attach the domain to the site you
          want it to serve. HTTPS is issued automatically once DNS resolves.
        </p>
        <TryIt title="Attach your domain">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Copy the public IP from <strong>Networking</strong>.</li>
            <li className="pl-2">At your registrar, add an A record for your domain pointing to that IP.</li>
            <li className="pl-2">In <strong>Custom domain</strong>, add the domain and choose the site it should serve.</li>
          </ol>
          <p>
            Keep the record <strong>DNS-only</strong>. If your provider offers a proxy, such as Cloudflare&apos;s orange
            cloud, turn it off. DNS changes can take a few minutes to an hour.
          </p>
        </TryIt>

        <h2>Raw TCP ports</h2>
        <p>
          Use <strong>Publish a TCP port</strong> when your service does not speak HTTP. Choose the port your app
          listens on inside the instance; the platform gives you a public port.
        </p>
        <ul>
          <li>Up to 10 published ports per instance, including SSH.</li>
          <li>TCP only. The platform does not add TLS to raw TCP, so secure the service yourself.</li>
          <li>Published ports are open to the internet. Never expose a database without authentication.</li>
          <li>Use <strong>Sites</strong> for ports 80 and 443 instead of publishing them directly.</li>
        </ul>

        <h2>Firewall & outbound traffic</h2>
        <ul>
          <li>Outbound port 25 is blocked. Use an email provider such as SendGrid, Postmark, or SES.</li>
          <li>Your instance is isolated from other customers&apos; instances.</li>
          <li>Custom inbound firewall rules are not available yet.</li>
        </ul>
        <p>To preview an app locally without exposing it, forward the port over SSH:</p>
        <TerminalPreview showLineNumbers lines={[
          "$ ssh -N -p 22000 root@203.0.113.10 -L 8080:127.0.0.1:8080",
          "# then open http://localhost:8080",
        ]} />
        <p>
          Need the full walkthrough? Read <a className="text-accent underline underline-offset-2" href="/docs/custom-domains">Custom domains</a>{" "}
          or <a className="text-accent underline underline-offset-2" href="/docs/tcp-ports">Raw TCP ports</a>.
        </p>
      </>
    ),
  },
  {
    slug: "custom-domains",
    title: "Custom domains",
    description: "Point your own hostname at a site, verify DNS, get HTTPS, and avoid the common certificate traps.",
    related: ["website-hosting", "networking-firewall", "tcp-ports", "platform-limits"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Custom domain - DNS record, edge certificate, and site origin" />
        <h2>What a custom domain does</h2>
        <p>
          A custom domain binds your own hostname (for example <span className="font-mono">www.example.com</span>) to
          one <strong>site</strong> on one instance. The node edge terminates TLS, gets a certificate for the
          hostname, and forwards requests to that site&apos;s origin port.
        </p>
        <ul>
          <li><strong>One hostname maps to one site.</strong> If it is already attached elsewhere, the platform rejects the second claim.</li>
          <li><strong>The NairaCloud address keeps working.</strong> Attaching a custom domain does not remove the platform hostname or the sslip alias.</li>
          <li><strong>We never edit your DNS.</strong> You create the record at your provider; we verify it and issue the certificate.</li>
          <li><strong>Platform-managed names are reserved.</strong> You cannot attach a name under <span className="font-mono">.sslip.io</span> or <span className="font-mono">.nairacloud.xyz</span>.</li>
        </ul>
        <h2>Step by step</h2>
        <ol>
          <li>Open the instance&apos;s <strong>Networking</strong> tab and copy the node&apos;s public IPv4.</li>
          <li>At your DNS provider, add an <strong>A record</strong> for the hostname, pointing at that IP.</li>
          <li>In <strong>Custom domain</strong>, choose the site that should receive the hostname and attach it.</li>
          <li>Wait for the checklist: DNS resolving, pointing here, certificate issued.</li>
        </ol>
        <table>
          <thead>
            <tr><th>Hostname you want</th><th>Record</th><th>Name</th><th>Value</th></tr>
          </thead>
          <tbody>
            <tr><td><span className="font-mono">example.com</span></td><td>A</td><td><span className="font-mono">@</span></td><td>node IPv4</td></tr>
            <tr><td><span className="font-mono">www.example.com</span></td><td>A</td><td><span className="font-mono">www</span></td><td>node IPv4</td></tr>
            <tr><td><span className="font-mono">api.example.com</span></td><td>A</td><td><span className="font-mono">api</span></td><td>node IPv4</td></tr>
          </tbody>
        </table>
        <p>Use an A record for an apex or subdomain. Do not use a CNAME at the apex unless your provider supports it. TTL can be the default or 300 seconds while you test.</p>
        <h2>Cloudflare and other proxies</h2>
        <p>
          If your provider offers a proxy (Cloudflare&apos;s orange cloud, for example), switch the record to{" "}
          <strong>DNS-only</strong> while the certificate is being issued. A proxy that terminates TLS in front of us
          can prevent the platform from completing its certificate challenge. You can turn the proxy back on after the
          certificate is valid, but keep in mind that the proxy will then see and forward the traffic.
        </p>
        <h2>Provider notes</h2>
        <table>
          <thead>
            <tr><th>Provider</th><th>Where to add the record</th><th>Watch out for</th></tr>
          </thead>
          <tbody>
            <tr><td>Cloudflare</td><td>DNS → Records → Add record</td><td>Set proxy status to <strong>DNS only</strong> until the certificate is issued.</td></tr>
            <tr><td>Namecheap</td><td>Domain List → Manage → Advanced DNS</td><td>Use <strong>A Record</strong>; delete conflicting parking records.</td></tr>
            <tr><td>GoDaddy</td><td>DNS → Add New Record</td><td>Use the node IP, not a forwarding URL.</td></tr>
            <tr><td>Porkbun</td><td>DNS Records → Add Record</td><td>Leave the TTL at default or 300.</td></tr>
            <tr><td>Any other provider</td><td>DNS zone editor</td><td>The record type is <strong>A</strong>; the value is the node IPv4.</td></tr>
          </tbody>
        </table>
        <h2>Troubleshooting</h2>
        <table>
          <thead>
            <tr><th>Symptom</th><th>What to check</th></tr>
          </thead>
          <tbody>
            <tr><td>Hostname already attached</td><td>Remove it from the other instance first, or contact support if you own both.</td></tr>
            <tr><td>DNS does not resolve</td><td>Wait for propagation, check the record name, and confirm there is no conflicting CNAME or parking page.</td></tr>
            <tr><td>Certificate failed</td><td>Confirm the A record points at this node, not your old host, and that the proxy is off while issuing.</td></tr>
            <tr><td>502 after the domain works</td><td>The domain is reaching the edge, but nothing is listening on the site&apos;s origin port. Test inside the instance with <span className="font-mono">curl http://127.0.0.1:&lt;port&gt;</span>.</td></tr>
            <tr><td>Wrong site answers</td><td>The hostname is attached to a different site. Detach it and re-attach it to the correct one.</td></tr>
          </tbody>
        </table>
        <h2>Detaching a domain</h2>
        <p>
          Removing a custom domain releases our route and certificate. Requests to the hostname stop reaching your
          instance. Your DNS record stays exactly where it is; delete it at your provider if you no longer need it.
          Existing links break, so plan the change.
        </p>
      </>
    ),
  },
  {
    slug: "own-domain-backend-frontend",
    title: "Own domain on a plain instance",
    description: "Expose a backend plus a frontend on one OS instance under your own custom domain.",
    related: ["custom-domains", "networking-firewall", "creating-an-instance", "tcp-ports"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Own domain - backend and frontend on one instance" />
        <h2>When this is for you</h2>
        <p>
          You are running your own backend and frontend on a plain OS instance (Ubuntu/Debian). You want visitors to reach both under your own hostname, for example
          <span className="font-mono">https://shop.example.com</span> for the storefront and
          <span className="font-mono">https://shop.example.com/api</span> (or a subdomain) for the backend.
        </p>
        <h2>Option 1 — one site, one origin port</h2>
        <p>
          The simplest setup is one <strong>web</strong> site whose origin port is the port your server listens on.
          Run a single process (or a tiny reverse proxy such as Caddy inside the instance) that serves both the
          frontend and the backend, routing by path.
        </p>
        <ul>
          <li>SSH into the instance and start your app so it listens on a port, e.g. <span className="font-mono">3000</span>.</li>
          <li>In <strong>Networking → Sites</strong>, set the <span className="font-mono">web</span> site origin port to <span className="font-mono">3000</span>.</li>
          <li>Attach your domain to the <span className="font-mono">web</span> site (see <a className="text-accent underline underline-offset-2" href="/docs/custom-domains">Custom domains</a>).</li>
          <li>Point an A record at your node&rsquo;s public IP.</li>
        </ul>
        <p>Visitors reach everything at <span className="font-mono">https://your-domain.com</span>; the edge forwards to your instance on port 3000.</p>
        <h2>Option 2 — separate sites for frontend and backend</h2>
        <p>
          If you prefer separate processes (frontend on 3000, backend API on 8000), add a second site with its own label
          and origin port. The frontend stays on <span className="font-mono">web</span>; the API gets a label such as
          <span className="font-mono">api</span>.
        </p>
        <ol>
          <li>Run the frontend on port <span className="font-mono">3000</span> and the backend on port <span className="font-mono">8000</span>, both bound to <span className="font-mono">0.0.0.0</span>.</li>
          <li>In <strong>Networking → Sites</strong>, keep <span className="font-mono">web</span> on origin port <span className="font-mono">3000</span>.</li>
          <li>Add a site labeled <span className="font-mono">api</span> with origin port <span className="font-mono">8000</span>.</li>
          <li>Attach your domain to <span className="font-mono">web</span> and a subdomain (for example <span className="font-mono">api.your-domain.com</span>) to <span className="font-mono">api</span>.</li>
        </ol>
        <p>The public URLs become <span className="font-mono">https://your-domain.com</span> and
          <span className="font-mono">https://api-your-domain.nairacloud.xyz</span> (or the custom domain you attach to
          <span className="font-mono">api</span>).
        </p>
        <h2>Important notes</h2>
        <ul>
          <li><strong>Bind to 0.0.0.0 inside the instance.</strong> The edge proxies to the guest IP; listening only on 127.0.0.1 returns 502.</li>
          <li><strong>Origin ports 80 and 443 are owned by the node edge.</strong> Do not set a site origin port to 80 or 443 -- use your app&rsquo;s real port (3000, 8000, etc.).</li>
          <li><strong>Denied origin ports:</strong> 22, 25, 53, 137, 138, 139, 445, 1900, and 5353 cannot be site origin ports.</li>
          <li><strong>Keep the DNS record DNS-only</strong> (no Cloudflare orange-cloud proxy) while the certificate is issued.</li>
          <li><strong>One hostname maps to one site.</strong> A custom domain already attached elsewhere cannot be claimed again.</li>
          {/* <li>This is separate from marketplace apps. Marketplace apps get their own short route such as
            <span className="font-mono">installId-hostname.nairacloud.xyz</span>; plain OS instances use the default
            <span className="font-mono">hostname.nairacloud.xyz</span> plus any custom domains you attach.</li> */}
        </ul>
        <TryIt title="Get your domain live on a plain instance">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Deploy an Ubuntu 24.04 instance and SSH in.</li>
            <li className="pl-2">Start your app on port <span className="font-mono">3000</span> bound to <span className="font-mono">0.0.0.0</span>.</li>
            <li className="pl-2">Copy the node&rsquo;s public IP from <strong>Networking</strong>.</li>
            <li className="pl-2">Add an A record for your domain at your registrar, pointing at that IP.</li>
            <li className="pl-2">Set the <span className="font-mono">web</span> site origin port to <span className="font-mono">3000</span> and attach your domain to it.</li>
            <li className="pl-2">Wait for the checklist: DNS resolving, pointing here, certificate issued.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "tcp-ports",
    title: "Raw TCP ports",
    description: "Publish a database, game server, or MQTT broker on a platform-allocated public port, with the exposure and limits stated plainly.",
    related: ["networking-firewall", "custom-domains", "platform-limits", "deploy-api"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Raw TCP - platform-allocated public port forwarding to a container port" />
        <h2>When to publish a TCP port</h2>
        <p>
          The shared edge handles HTTP and HTTPS. If your service speaks raw TCP -- PostgreSQL, MySQL, Redis, a
          Minecraft or Valheim server, an MQTT broker, or a custom protocol -- publish a TCP port instead.
        </p>
        <p><strong>Do not publish a port for a website or API.</strong> Use a site instead: you get HTTPS, a hostname, and a certificate without exposing an extra port.</p>
        <h2>How publishing works</h2>
        <ol>
          <li>Open the instance&apos;s <strong>Networking</strong> tab.</li>
          <li>Under <strong>Publish a TCP port</strong>, enter the port your service listens on inside the instance.</li>
          <li>Choose a purpose (database, game server, MQTT, or other) so the dashboard can show the right warning.</li>
          <li>Save. The platform allocates a public host port and shows the endpoint as <span className="font-mono">tcp://&lt;node-ip&gt;:&lt;public-port&gt;</span>.</li>
        </ol>
        <p>
          The public port is chosen by the platform, starting at <strong>23000</strong>. You never choose it yourself,
          so two tenants cannot collide and nobody can squat on a well-known port.
        </p>
        <h2>Limits</h2>
        <ul>
          <li><strong>10 published ports per instance</strong>, including the SSH mapping. The dashboard shows the count before you add another.</li>
          <li><strong>Denied origin ports:</strong> 22, 25, 53, 137, 138, 139, 445, 1900, and 5353.</li>
          <li><strong>One public port maps to one container port.</strong> Releasing it stops forwarding immediately.</li>
          <li><strong>Quotas are per instance, not per account.</strong> A second instance gets its own allocation.</li>
        </ul>
        <h2>Exposure warning</h2>
        <p>
          A published port is reachable from the internet. Anyone who finds it can connect to your service. Use
          authentication, strong passwords or keys, and TLS where the protocol supports it. A database published
          without TLS sends credentials and data in clear text. If you only need local access, use an SSH tunnel
          instead:
        </p>
        <TerminalPreview showLineNumbers lines={[
          "$ ssh -N -p <sshPort> root@<node-ip> -L 5432:127.0.0.1:5432",
          "# then connect to localhost:5432 on your machine",
        ]} />
        <h2>Examples</h2>
        <table>
          <thead>
            <tr><th>Service</th><th>Container port</th><th>What to do</th></tr>
          </thead>
          <tbody>
            <tr><td>PostgreSQL</td><td><span className="font-mono">5432</span></td><td>Require TLS and a strong password; restrict who knows the endpoint.</td></tr>
            <tr><td>Minecraft</td><td><span className="font-mono">25565</span></td><td>Enable whitelist and keep the server patched; game protocols are often amplified.</td></tr>
            <tr><td>MQTT</td><td><span className="font-mono">1883</span> or <span className="font-mono">8883</span></td><td>Prefer 8883 with TLS, and require authentication.</td></tr>
            <tr><td>Redis</td><td><span className="font-mono">6379</span></td><td>Never expose Redis without a password and a trusted network; prefer an SSH tunnel.</td></tr>
          </tbody>
        </table>
        <h2>Health and release</h2>
        <p>
          The dashboard shows the mapping and whether the public port is reachable. If the mapping exists but nothing
          listens on the container port, the service is down, not the allocation. Fix the listener, then re-check.
        </p>
        <p>
          To release a port, use <strong>Remove</strong> next to the mapping. Traffic to the public port stops
          immediately; nothing else on the instance changes. Releasing a port does not stop your container.
        </p>
        <h2>Troubleshooting</h2>
        <table>
          <thead>
            <tr><th>Symptom</th><th>Check</th></tr>
          </thead>
          <tbody>
            <tr><td>Connection refused</td><td>The service is not listening inside the instance, or it is bound to <span className="font-mono">127.0.0.1</span>. Bind to <span className="font-mono">0.0.0.0</span>.</td></tr>
            <tr><td>Timeout</td><td>The service is listening but the host firewall or the protocol is not passing traffic. Check the container logs first.</td></tr>
            <tr><td>Port limit reached</td><td>You have 10 mappings including SSH. Release an unused port before adding another.</td></tr>
            <tr><td>Port denied</td><td>Choose a different origin port. SMTP, SMB, NetBIOS, mDNS, SSDP, and DNS are blocked.</td></tr>
          </tbody>
        </table>
      </>
    ),
  },
  {
    slug: "platform-limits",
    title: "Platform limits & fair use",
    description: "The real limits on sites, published ports, resources, SSH, and network egress -- and what happens when a tenant affects others.",
    related: ["networking-firewall", "tcp-ports", "custom-domains", "quarantine-appeals"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Platform limits - sites, ports, resources, and network isolation" />
        <h2>HTTP sites</h2>
        <table>
          <thead>
            <tr><th>Limit</th><th>Value</th><th>Notes</th></tr>
          </thead>
          <tbody>
            <tr><td>Sites per instance</td><td><strong>10</strong></td><td>Each site has a label and an origin port. The default site is <span className="font-mono">web</span> on port 80.</td></tr>
            <tr><td>Origin port</td><td>1--65535</td><td>Ports 22, 25, 53, 137, 138, 139, 445, 1900, and 5353 are denied.</td></tr>
            <tr><td>Public HTTP ports</td><td>80 and 443 only</td><td>Owned by the node edge. Do not publish them to your instance.</td></tr>
            <tr><td>Path routing</td><td>One site per app</td><td>Use labels for separate apps. A guest reverse proxy is optional for path routing behind one site.</td></tr>
          </tbody>
        </table>
        <h2>Raw TCP</h2>
        <ul>
          <li><strong>10 published ports per instance</strong>, including SSH.</li>
          <li>Public ports are allocated by the platform from <strong>23000</strong> upward.</li>
          <li>Origin ports 22, 25, 53, 137, 138, 139, 445, 1900, and 5353 are denied.</li>
        </ul>
        <h2>Resources</h2>
        <p>
          CPU, RAM, and disk come from your plan. The instance is capped at those limits, and its writable layer is
          quota-limited to the plan&apos;s storage. Overrunning memory can slow the instance or cause the kernel to
          terminate a process; it cannot consume the whole node.
        </p>
        <h2>Network</h2>
        <table>
          <thead>
            <tr><th>Control</th><th>Behaviour</th></tr>
          </thead>
          <tbody>
            <tr><td>SMTP (port 25)</td><td>Blocked. Use a transactional email provider.</td></tr>
            <tr><td>Cloud metadata</td><td><span className="font-mono">169.254.169.254</span> blocked.</td></tr>
            <tr><td>Control plane</td><td>Not reachable from instances.</td></tr>
            <tr><td>Inter-instance traffic</td><td>Blocked. Instances cannot reach each other over the node bridge.</td></tr>
            <tr><td>Host services</td><td>Instances cannot reach host SSH, the edge admin API, or the agent.</td></tr>
          </tbody>
        </table>
        <h2>SSH</h2>
        <ul>
          <li>Each instance gets one unique host SSH port. The port is stable across restart and rebuild.</li>
          <li>Key authentication is the default; password login is an explicit opt-in.</li>
          <li>The root password is never written to the guest filesystem.</li>
        </ul>
        <h2>Availability</h2>
        <p>
          Each instance lives on one node. There is no cluster-wide load balancer or automatic failover yet. If an
          instance moves, its sslip alias changes with the node IP; its NairaCloud address and a custom domain can be
          re-pointed.
        </p>
        <h2>Fair use and abuse</h2>
        <p>
          Do not scan the shared node or other tenants&apos; ports, run crypto mining, send bulk email, or run a public
          proxy or Tor exit. Those rules and the enforcement path are in the{" "}
          <a className="text-accent underline underline-offset-2" href="/aup">Acceptable Use Policy</a>. For
          vulnerabilities in the platform itself, email <span className="font-mono">security@nairacloud.xyz</span>;
          good-faith research is covered by the safe-harbour section of that policy.
        </p>
      </>
    ),
  },
  {
    slug: "billing-subscriptions",
    title: "Billing & subscriptions",
    description: "Naira pricing, pay-as-you-use rank-up, cards, and the grace window.",
    related: ["getting-started", "api-reference", "vps-monitoring"],
    illustration: "/illustrations/billing-subscriptions.webp",
    body: (
      <>
        <Illustration src="/illustrations/billing-subscriptions.webp" alt="Billing and subscriptions - plans, payment methods, and invoices" />
        <h2>How you're charged</h2>
        <ul>
          <li>Prices are per server, per month, in naira. Currency conversion is the card network's problem, never yours.</li>
          <li>You're charged when provisioning starts; the card on file is billed via Paystack, or funds are drawn from your wallet.</li>
          <li>Renewals are pay-as-you-use: the plan base (for example STARTER at 1 vCPU / 1 GB) plus any resource overage for peak CPU, RAM, and egress above the plan.</li>
          <li>Move to a bigger or smaller plan any time. The change applies right away and your next invoice uses the new price -- there's no mid-cycle proration.</li>
        </ul>
        <h2>Pay as you go</h2>
        <p>
          On a paid plan (Starter or higher), open the instance Overview and enable <strong>Pay as you go</strong>.
          You pay for the resources you use: the plan base plus peak CPU, RAM, and egress above the plan at
          platform rates. User or MAU counts are not billed. If the cluster needs more CPU or RAM, we autoscale
          it. If nothing peaks above the plan, you only pay the plan price. Disable PAYG any time to return to a
          flat plan bill. Rates, the upcoming estimate, and an estimated cost chart are on Dashboard → Usage.
        </p>
        <h2>Subscriptions</h2>
        <p>Billing - Subscriptions lists one subscription per server. Change plans there; cancelling switches billing off at the end of the paid period.</p>
        <h2>If a payment fails</h2>
        <p>You get a three-day grace window. A banner appears on the dashboard, you update your card, and your servers keep running. After the window, servers suspend; nothing is deleted for another fourteen days.</p>
        <h2>Invoices</h2>
        <p>Every charge produces a naira invoice under Billing - Invoices. Expand a row to see base and overage line items; download as a page you can print or save as PDF from your browser.</p>
        <TryIt title="Follow a real billing cycle">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Deploy a STARTER server (1 vCPU / 1 GB) and watch the first invoice arrive.</li>
            <li className="pl-2">On Overview, rank up to 2 vCPU / 2 GB if the app needs more. Check Usage for the renewal estimate with overage lines.</li>
            <li className="pl-2">Or move the subscription to BASIC on Billing - Subscriptions if you prefer a larger included plan.</li>
            <li className="pl-2">Delete the server and billing ends.</li>
          </ol>
          <TerminalPreview showLineNumbers language="text" title="invoice" lines={["Invoice NC-2026-00042", "STARTER base              N3,500.00", "Extra vCPU · 1             N700.00", "Extra RAM · 1 GB           N700.00", "Total                      N4,900.00", "Paid on 12 Jun 2026"]} />
          <p>Every step shows up in email and in Billing - Invoices, so you always know where your naira went.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "capability-profiles",
    title: "Capability profiles & security",
    description: "minimal, docker, full -- isolation levels, read-only rootfs, clusters, and when to use each.",
    related: ["creating-an-instance", "networking-firewall", "deploy-web-app", "deploy-api", "deploy-backend", "quarantine-appeals"],
    illustration: "/illustrations/networking-firewall.webp",
    body: (
      <>
        <Illustration src="/illustrations/networking-firewall.webp" alt="Capability profiles - isolation levels and security boundaries" />
        <h2>Every plan has a capability profile (<code className="font-mono">capSet</code>)</h2>
        <p>The <code className="font-mono">capSet</code> determines your instance's isolation level, what capabilities it has, and whether it can run clusters.</p>
        <table>
          <thead>
            <tr><th>Profile</th><th>Rootfs</th><th>AppArmor</th><th>no-new-privileges</th><th>Clusters</th><th>Best for</th></tr>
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
              <td>Apps, Docker Compose, clusters, build pipelines</td>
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
        <h3><code className="font-mono">docker</code> — clusters (default for app plans)</h3>
        <ul>
          <li>Full Docker daemon inside the instance (clusters)</li>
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
            <tr><td>Website edge</td><td>One Caddy on the node owns 80/443; Host header selects the instance, unknown Hosts return 404</td></tr>
          </tbody>
        </table>
        <p>If the runtime monitor ever detects a breakout attempt, the node auto-suspends the instance. You get a 2-day window to appeal. See <a className="text-accent underline underline-offset-2" href="/docs/quarantine-appeals">Instance quarantines &amp; appeals</a>.</p>
        <h2>Disk isolation (all plans)</h2>
        <p>Each instance gets a dedicated ext4 disk image (sized to plan's storageGb), loop-mounted at <code className="font-mono">/var/lib/docker</code> inside the container. The instance sees only its allocated GB -- not the host's total disk.</p>
        <h2>Instance identity</h2>
        <ul>
          <li>Instance ID: non-enumerable <code className="font-mono">cuid</code></li>
          <li>Public IP: the node&apos;s IPv4, shared by instances on that node</li>
          <li>Private IP: 10.20.0.x on the node&apos;s data network</li>
          <li>SSH port: persisted across rebuild</li>
          <li>Website host: <code className="font-mono">&lt;hostname&gt;.nairacloud.xyz</code> for the default <code className="font-mono">web</code> site; <code className="font-mono">&lt;label&gt;-&lt;hostname&gt;.nairacloud.xyz</code> for other sites, routed by the node edge</li>
        </ul>
        <TryIt title="Check your instance's profile">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">SSH into your instance</li>
            <li className="pl-2">Run: <code className="font-mono">cat /run/nairacloud/credentials.conf</code></li>
          </ol>
          <TerminalPreview showLineNumbers lines={["NAIRACLOUD_CAP_SET=docker", "NAIRACLOUD_HOSTNAME=my-site"]} />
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
          <li>Follow the documented network rules -- egress filtering and inter-instance isolation apply to every plan.</li>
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
          <li><span className="font-mono">GET /v1/instances</span> -- list. Each server includes id, hostname, status, sshPort, plan, <span className="font-mono">routes[]</span>, <span className="font-mono">websiteUrl</span>, and <span className="font-mono">webOriginPort</span>.</li>
          <li><span className="font-mono">POST /v1/instances/:id/start | /stop | /rebuild</span> -- lifecycle. Rebuild keeps the same SSH port and site Hosts.</li>
          <li><span className="font-mono">DELETE /v1/instances/:id</span> -- delete after confirmation.</li>
        </ul>
        <h2>Website & networking</h2>
        <ul>
          <li><span className="font-mono">POST /v1/instances/:id/routes</span> -- add a site (body: <span className="font-mono">{`{ "label": "api", "originPort": 3000 }`}</span>). The response includes the NairaCloud hostname <span className="font-mono">api-&lt;hostname&gt;.nairacloud.xyz</span> and the sslip alias.</li>
          <li><span className="font-mono">PATCH /v1/instances/:id/routes/:label</span> -- change that site&apos;s origin port.</li>
          <li><span className="font-mono">DELETE /v1/instances/:id/routes/:label</span> -- remove a site (at least one must remain).</li>
          <li><span className="font-mono">PATCH /v1/instances/:id/web-origin</span> -- alias for updating the default <span className="font-mono">web</span> site origin.</li>
          <li><span className="font-mono">POST /v1/instances/:id/domains</span> -- attach a custom domain (optional <span className="font-mono">routeLabel</span>) after its A record points at the node IP.</li>
          <li><span className="font-mono">DELETE /v1/instances/:id/domains/:domain</span> -- detach a custom domain.</li>
          <li><span className="font-mono">POST /v1/instances/:id/ports</span> -- publish a raw TCP port (body: <span className="font-mono">{`{ "containerPort": 5432 }`}</span>). The platform returns the allocated public <span className="font-mono">hostPort</span>.</li>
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
    title: "Docker & Caddy inside an instance",
    description: "Run several containers behind one internal Caddy port while the platform edge handles HTTPS.",
    related: ["website-hosting", "deploy-web-app", "deploy-api", "caddy"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Docker and Caddy - containers behind an internal proxy" />
        <h2>Why Docker + Caddy inside the instance</h2>
        <p>
          Docker isolates your services. Caddy, running on a single port such as <span className="font-mono">8080</span>,
          routes between them. The <strong>platform edge</strong> handles public HTTPS, so you do not run Caddy on
          80/443 and you do not need certificates in the guest.
        </p>
        <h2>Project structure</h2>
        <TerminalPreview showLineNumbers language="text" title="paths" lines={[
          "~/apps/api/docker-compose.yml",
          "~/apps/api/Caddyfile",
        ]} />
        <h2>Compose</h2>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  proxy:',
          '    image: caddy:2',
          '    restart: unless-stopped',
          '    ports: ["8080:8080"]',
          '    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro"]',
          '  api:',
          '    image: ghcr.io/yourorg/api:latest',
          '    restart: unless-stopped',
        ]} />
        <TerminalPreview showLineNumbers language="text" title="Caddyfile" lines={[
          ":8080 {",
          "    reverse_proxy api:3000",
          "}",
        ]} />
        <TryIt title="Deploy an API behind Caddy">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">mkdir -p ~/apps/hello &amp;&amp; cd ~/apps/hello</li>
            <li className="pl-2">Create docker-compose.yml and Caddyfile.</li>
            <li className="pl-2">Run: docker compose up -d --build</li>
            <li className="pl-2">In Sites, set the web origin to 8080 (or add a site) and open the HTTPS URL.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "website-hosting",
    title: "Host a website",
    description: "Put a website online on your instance, get an HTTPS URL, and attach your own domain.",
    related: ["deploy-website", "deploy-web-app", "networking-firewall", "caddy"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Website hosting - a site, its public URL, and its origin port" />
        <h2>What a site is</h2>
        <p>
          A site connects a public HTTPS address to a port inside your instance. You run the app; we handle the
          address, certificate, and routing.
        </p>
        <ul>
          <li>Every instance starts with one site: <strong>web</strong> on port <strong>80</strong>.</li>
          <li>You can add up to 10 sites per instance.</li>
          <li>Labels use lowercase letters, digits, and dashes. A few names, such as <strong>www</strong>, <strong>mail</strong>, <strong>admin</strong>, and <strong>cdn</strong>, are reserved.</li>
          <li>You do not need to install Caddy or publish ports 80/443.</li>
          <li>
            The default site gets a Vercel-style address, <span className="font-mono">https://my-site.nairacloud.xyz</span>.
            Additional sites get a label, for example <span className="font-mono">https://api-my-site.nairacloud.xyz</span>.
            The matching sslip alias, <span className="font-mono">https://203.0.113.10.my-site.sslip.io</span>, is
            there if the NairaCloud address is not resolving yet.
          </li>
        </ul>
        <p className="text-sm text-text-muted">
          Examples use <code className="font-mono">203.0.113.10</code>, a reserved documentation address. Use the
          values shown in your dashboard.
        </p>

        <h2>Put a site online</h2>
        <ol>
          <li>Run your app on a port inside the instance. It must listen on <strong>0.0.0.0</strong>, not <strong>127.0.0.1</strong>.</li>
          <li>Open <strong>Networking → Sites</strong>. For the default site, set <strong>web</strong> to that port. For another app, choose <strong>Add a site</strong> and give it a label and port.</li>
          <li>Open the HTTPS URL shown on the site card. The first request may take a few seconds while the certificate is issued.</li>
        </ol>
        <TerminalPreview showLineNumbers lines={[
          "$ # Inside the instance: serve a static file on port 8080",
          "$ mkdir -p ~/site && echo '<h1>Hello from NairaCloud</h1>' > ~/site/index.html",
          "$ cd ~/site && python3 -m http.server 8080 --bind 0.0.0.0",
          "",
          "# Or run nginx in Docker:",
          "$ docker run -d --name site --restart unless-stopped \\",
          "    -p 8080:80 -v ~/site:/usr/share/nginx/html:ro nginx:alpine",
        ]} />
        <p>
          If your app only listens on <strong>127.0.0.1</strong>, visitors will get a <strong>502</strong>. Bind it to{" "}
          <strong>0.0.0.0</strong> inside the instance.
        </p>

        <h2>Use your own domain</h2>
        <ol>
          <li>Copy the public IP from the instance&apos;s <strong>Networking</strong> tab.</li>
          <li>At your DNS provider, add an <strong>A record</strong> for the hostname pointing at that IP.</li>
          <li>In <strong>Custom domain</strong>, choose the site that should receive it and attach the hostname. HTTPS is issued automatically.</li>
        </ol>
        <p>
          Keep the record <strong>DNS-only</strong> until the certificate is issued. If your provider offers a proxy,
          such as Cloudflare&apos;s orange cloud, turn it off. DNS changes can take a few minutes to an hour.
        </p>

        <h2>Several apps on one instance</h2>
        <p>Give each app its own site. Each gets a separate public hostname and certificate.</p>
        <table>
          <thead>
            <tr><th>App</th><th>Label</th><th>Port inside instance</th><th>Example URL</th></tr>
          </thead>
          <tbody>
            <tr><td>Main website</td><td><span className="font-mono">web</span></td><td>80</td><td><span className="font-mono">https://my-site.nairacloud.xyz</span></td></tr>
            <tr><td>API</td><td><span className="font-mono">api</span></td><td>3000</td><td><span className="font-mono">https://api-my-site.nairacloud.xyz</span></td></tr>
            <tr><td>Docs</td><td><span className="font-mono">docs</span></td><td>8080</td><td><span className="font-mono">https://docs-my-site.nairacloud.xyz</span></td></tr>
          </tbody>
        </table>
        <p>
          If several containers must share one hostname, run your own reverse proxy on one port inside the instance
          and point a single site at it. Use path routing there if you need <span className="font-mono">/api</span>{" "}
          and <span className="font-mono">/</span> on the same domain.
        </p>

        <h2>Good to know</h2>
        <ul>
          <li>A site is tied to one instance. If the instance moves to another node, the platform updates the NairaCloud DNS record, and the sslip alias changes with the node IP. Custom domains need to be re-pointed at the new node IP.</li>
          <li>There is no cluster-wide load balancer or automatic failover yet.</li>
          <li>Your app should speak plain HTTP inside the instance. We handle HTTPS for visitors.</li>
          <li>Use <strong>Publish a TCP port</strong> for databases, game servers, MQTT, or other raw TCP, not for websites.</li>
          <li>The platform URL is public. Do not treat it as a secret.</li>
          <li>Renaming a site changes its URL immediately. Old links stop working.</li>
          <li>Deleting a site removes its URL and certificate; the instance keeps running.</li>
        </ul>

        <h2>Common problems</h2>
        <table>
          <thead>
            <tr><th>Symptom</th><th>Check</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>404 &ldquo;No site configured&rdquo;</strong></td><td>Use the exact HTTPS URL from the site card. The bare IP and unknown hostnames return 404.</td></tr>
            <tr><td><strong>502 Bad Gateway</strong></td><td>Nothing is listening on the site&apos;s port, the app is bound to 127.0.0.1, or the port is wrong. Test with <span className="font-mono">curl http://127.0.0.1:&lt;port&gt;</span> inside the instance.</td></tr>
            <tr><td><strong>403 Forbidden</strong></td><td>Your app is rejecting the request. The platform does not add authentication.</td></tr>
            <tr><td><strong>Certificate not ready</strong></td><td>Wait a few seconds and reload. For a custom domain, confirm the A record points at your public IP and is DNS-only.</td></tr>
            <tr><td><strong>Custom domain will not attach</strong></td><td>DNS has not propagated yet, or the name is already used by another site.</td></tr>
          </tbody>
        </table>
      </>
    ),
  },
  {
    slug: "deploy-web-app",
    title: "Deploy a web app (frontend + backend)",
    description: "Run frontend and backend containers behind an internal proxy, with the platform edge handling HTTPS.",
    related: ["website-hosting", "docker-caddy", "creating-an-instance", "networking-firewall"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Web app deployment - frontend, backend, and an internal reverse proxy" />
        <h2>What you'll run</h2>
        <p>A frontend container, a backend container, and a database -- all on one instance. An optional Caddy container runs on port <span className="font-mono">8080</span> inside the instance and routes between them. The node edge terminates HTTPS and forwards to that port.</p>
        <h2>Before you start</h2>
        <ul>
          <li>An instance (a <span className="font-mono">docker</span> capability profile if you want Docker Compose).</li>
          <li>Your app and frontend images pushed to a registry.</li>
          <li>No domain needed: every instance gets an HTTPS URL automatically. A custom domain is optional.</li>
        </ul>
        <h2>Project structure</h2>
        <TerminalPreview showLineNumbers language="text" title="paths" lines={[
          "mkdir -p ~/apps/myapp",
          "~/apps/myapp/docker-compose.yml",
          "~/apps/myapp/Caddyfile",
        ]} />
        <h2>docker-compose.yml</h2>
        <p>
          The proxy publishes only <span className="font-mono">8080</span> inside the instance. The node edge owns
          the public <span className="font-mono">80</span>/<span className="font-mono">443</span>, so there is no
          need to map those ports here.
        </p>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  proxy:',
          '    image: caddy:2',
          '    restart: unless-stopped',
          '    ports: ["8080:8080"]',
          '    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro", "caddy_data:/data"]',
          '    depends_on: [frontend, backend]',
          '  frontend:',
          '    image: ghcr.io/yourorg/frontend:latest',
          '    restart: unless-stopped',
          '  backend:',
          '    image: ghcr.io/yourorg/backend:latest',
          '    restart: unless-stopped',
          '    environment: { DATABASE_URL: "postgresql://user:pass@db:5432/app" }',
          '  db:',
          '    image: postgres:16-alpine',
          '    volumes: ["pg_data:/var/lib/postgresql/data"]',
          '    environment: { POSTGRES_DB: app, POSTGRES_USER: user, POSTGRES_PASSWORD: pass }',
          'volumes: { caddy_data: {}, pg_data: {} }',
        ]} />
        <h2>Caddyfile</h2>
        <p>
          This Caddy listens on <span className="font-mono">:8080</span> and does plain HTTP. TLS is handled by the
          platform edge, not by this container.
        </p>
        <TerminalPreview showLineNumbers language="text" lines={[
          ':8080 {',
          '    encode gzip',
          '    handle /api/* {',
          '        reverse_proxy backend:3000',
          '    }',
          '    handle {',
          '        reverse_proxy frontend:3000',
          '    }',
          '}',
        ]} />
        <h2>Launch</h2>
        <TerminalPreview showLineNumbers lines={["$ cd ~/apps/myapp", "$ docker compose up -d --build"]} />
        <h2>Point the platform at your proxy</h2>
        <p>
          In the dashboard, open the instance&apos;s <strong>Networking</strong> tab, set the <span className="font-mono">web</span> site origin port to{" "}
          <span className="font-mono">8080</span>, and save. Open the HTTPS URL shown there.
        </p>
        <TerminalPreview showLineNumbers lines={[
          "$ curl -s http://127.0.0.1:8080/health   # inside the instance",
          "$ curl -s https://<hostname>.nairacloud.xyz/health",
          "$ # If .nairacloud.xyz is not resolving yet:",
          "$ curl -s https://<node-ip>.<hostname>.sslip.io/health",
        ]} />
        <h2>Use your own domain</h2>
        <p>
          Add an A record for your domain pointing at the node IP, then attach it under{" "}
          <strong>Custom domain</strong> in the same Networking tab. The platform issues TLS for the new name; the
          guest proxy does not need any certificate configuration.
        </p>
        <TryIt title="Your web app in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, and run the commands above.</li>
            <li className="pl-2">In <strong>Sites</strong>, set the <span className="font-mono">web</span> origin to <span className="font-mono">8080</span>.</li>
            <li className="pl-2">Open the HTTPS URL from the dashboard -- no DNS record needed for the platform name.</li>
            <li className="pl-2">Optional: point your own domain at the node IP and attach it for a branded URL.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-api",
    title: "Deploy an API service",
    description: "Run an HTTP API on your instance and reach it over HTTPS through the platform edge.",
    related: ["website-hosting", "deploy-web-app", "deploy-websocket", "creating-an-instance"],
    illustration: "/illustrations/api-reference.webp",
    body: (
      <>
        <Illustration src="/illustrations/api-reference.webp" alt="API deployment - container behind the platform HTTPS edge" />
        <h2>What you'll run</h2>
        <p>
          A single container exposing an HTTP API on one port. The node edge terminates HTTPS and forwards requests
          to that port, so you do not need Caddy, a published host port, or a DNS record to get started.
        </p>
        <h2>Run the API</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d \\",
          "    --name my-api \\",
          "    --restart unless-stopped \\",
          "    -p 8080:8080 \\",
          "    -e DATABASE_URL=postgresql://user:pass@db:5432/app \\",
          "    -e NODE_ENV=production \\",
          "    ghcr.io/yourorg/your-api:latest",
        ]} />
        <p>
          Or use Compose. The container only needs to listen on <span className="font-mono">8080</span> inside the
          instance; there is no host port to publish for HTTP traffic.
        </p>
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
        <h2>Set the origin port and open the URL</h2>
        <ol>
          <li>Open the instance&apos;s <strong>Networking</strong> tab.</li>
          <li>In <strong>Sites</strong>, set the <span className="font-mono">web</span> origin to <span className="font-mono">8080</span> and save.</li>
          <li>Open the <strong>HTTPS URL</strong> shown there. A custom domain is optional.</li>
        </ol>
        <TerminalPreview showLineNumbers lines={[
          "$ # Inside the instance:",
          "$ curl -s http://127.0.0.1:8080/health",
          "$ # From anywhere:",
          "$ curl -s https://<hostname>.nairacloud.xyz/health",
          "$ # If .nairacloud.xyz is not resolving yet, use the sslip alias:",
        ]} />
        <p>
          Your app sees the original host and client address in <span className="font-mono">X-Forwarded-*</span>{" "}
          headers. If your framework has a <span className="font-mono">trust proxy</span> setting, enable it so
          generated URLs and client IPs are correct.
        </p>
        <h2>Raw TCP, gRPC, and other non-HTTP traffic</h2>
        <p>
          The website edge speaks HTTP. For a database, game server, MQTT broker, or raw TCP/gRPC service, use{" "}
          <strong>Publish a TCP port</strong> in the Networking tab. That gives you{" "}
          <span className="font-mono">tcp://&lt;node-ip&gt;:&lt;host-port&gt;</span>.
        </p>
        <TryIt title="Deploy your API in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, and run your container on port 8080.</li>
            <li className="pl-2">In Sites, set the web origin to 8080.</li>
            <li className="pl-2">Call <span className="font-mono">/health</span> on the HTTPS URL from your laptop.</li>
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
        <p>A long-running background service (worker, queue consumer, or scheduled job) that does not need a public port. Clusters are available on the instance for isolation.</p>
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
    description: "Run a real-time WebSocket server and reach it over WSS through the platform edge.",
    related: ["website-hosting", "deploy-api", "deploy-web-app", "caddy"],
    illustration: "/illustrations/instant-boot.webp",
    body: (
      <>
        <Illustration src="/illustrations/instant-boot.webp" alt="WebSocket deployment - real-time WebSocket server behind the platform edge" />
        <h2>What you'll run</h2>
        <p>
          A WebSocket server container on one port inside your instance. The node edge terminates TLS and proxies the
          upgrade, so clients connect with <span className="font-mono">wss://</span> to the same HTTPS URL as any
          other site. No ports 80/443 need to be published.
        </p>
        <h2>docker-compose.yml</h2>
        <TerminalPreview showLineNumbers language="yaml" lines={[
          'services:',
          '  ws:',
          '    image: ghcr.io/yourorg/ws-server:latest',
          '    restart: unless-stopped',
          '    ports: ["8080:8080"]',
          '    environment: { REDIS_URL: "redis://redis:6379" }',
          '  redis:',
          '    image: redis:7-alpine',
          '    restart: unless-stopped',
          '    volumes: ["redis_data:/data"]',
          'volumes: { redis_data: {} }',
        ]} />
        <h2>Set the origin port</h2>
        <p>
          In the dashboard, open <strong>Networking</strong>, set the <span className="font-mono">web</span> site origin port to{" "}
          <span className="font-mono">8080</span>, and save. Then use the HTTPS URL with your WebSocket path:
        </p>
        <TerminalPreview showLineNumbers lines={[
          "wss://<hostname>.nairacloud.xyz/ws",
        ]} />
        <h2>Launch & verify</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker compose up -d",
          "$ websocat wss://<hostname>.nairacloud.xyz/ws",
        ]} />
        <p>
          The edge forwards the original <span className="font-mono">Host</span>,{" "}
          <span className="font-mono">Origin</span>, and upgrade headers. Validate <span className="font-mono">Origin</span>{" "}
          in your server if you need to restrict which sites can connect.
        </p>
        <h2>Optional custom domain</h2>
        <p>
          Add an A record pointing at the node IP, attach the hostname under <strong>Custom domain</strong>, and use{" "}
          <span className="font-mono">wss://your-domain.com/ws</span>. Keep the DNS record DNS-only if your provider
          proxies traffic.
        </p>
        <TryIt title="WebSocket server in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, and run the compose file above.</li>
            <li className="pl-2">In Sites, set the web origin to 8080.</li>
            <li className="pl-2">Connect with <span className="font-mono">websocat wss://&lt;your-url&gt;/ws</span>.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "deploy-website",
    title: "Deploy a static website",
    description: "Serve HTML/CSS/JS files on your instance and publish them over HTTPS in minutes.",
    related: ["website-hosting", "deploy-web-app", "caddy", "creating-an-instance"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Static website deployment - files served from an instance" />
        <h2>What you'll run</h2>
        <p>
          Your built site files (from Next.js, Vite, Hugo, Astro, or a plain HTML folder) served by a small web server
          on one port inside the instance. The platform edge handles HTTPS, so there is no certificate setup and no
          need to publish ports 80/443.
        </p>
        <h2>Upload your files</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ # From your local machine:",
          "$ scp -P <sshPort> -r ./dist/* root@<node-ip>:/root/site/",
        ]} />
        <h2>Serve them on port 8080</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d \\",
          "    --name site \\",
          "    --restart unless-stopped \\",
          "    -p 8080:80 \\",
          "    -v /root/site:/usr/share/nginx/html:ro \\",
          "    nginx:alpine",
        ]} />
        <p>
          Prefer something smaller? <span className="font-mono">python3 -m http.server 8080 --bind 0.0.0.0</span>{" "}
          works for a quick test. For production, nginx or Caddy in Docker is a better fit.
        </p>
        <h2>SPA fallback (React/Vue/Svelte)</h2>
        <p>
          A single-page app needs unknown paths to return <span className="font-mono">index.html</span>. Run Caddy
          inside the instance on port 8080 with this Caddyfile:
        </p>
        <TerminalPreview showLineNumbers language="text" lines={[
          ":8080 {",
          "    root * /srv",
          "    encode gzip",
          "    try_files {path} /index.html",
          "    file_server",
          "}",
        ]} />
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d --name site --restart unless-stopped \\",
          "    -p 8080:8080 \\",
          "    -v /root/site:/srv:ro \\",
          "    -v /root/Caddyfile:/etc/caddy/Caddyfile:ro \\",
          "    caddy:2",
        ]} />
        <h2>Set the origin port and open the URL</h2>
        <p>
          In the dashboard, open <strong>Networking</strong>, set the <span className="font-mono">web</span> site origin to{" "}
          <span className="font-mono">8080</span>, and save. Open the HTTPS URL shown there.
        </p>
        <TerminalPreview showLineNumbers lines={[
          "$ curl -sI https://<hostname>.nairacloud.xyz",
          "$ curl -s https://<hostname>.nairacloud.xyz | head -1",
        ]} />
        <h2>Use your own domain</h2>
        <p>
          Add an A record pointing at the node IP, then attach the hostname under <strong>Custom domain</strong> in
          the same tab. The platform issues HTTPS automatically; keep the DNS record DNS-only if your provider offers
          a proxy.
        </p>
        <TryIt title="Live website in under 10 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Provision an instance, SSH in, and upload your built files.</li>
            <li className="pl-2">Serve them on port 8080 and set that as the web site origin in Sites.</li>
            <li className="pl-2">Open the HTTPS URL -- no DNS or certificate setup required.</li>
          </ol>
        </TryIt>
      </>
    ),
  },
  {
    slug: "caddy",
    title: "Caddy reverse proxy guide",
    description: "Optional in-guest Caddy for path routing; prefer multiple platform sites for separate Hosts.",
    related: ["website-hosting", "deploy-web-app", "deploy-api", "deploy-websocket"],
    illustration: "/illustrations/docker-caddy.webp",
    body: (
      <>
        <Illustration src="/illustrations/docker-caddy.webp" alt="Caddy reverse proxy inside an instance" />
        <h2>Do I need Caddy?</h2>
        <p>
          <strong>No, not for HTTPS.</strong> Every NairaCloud node already runs a Caddy edge on ports 80/443. It
          terminates TLS and forwards plain HTTP to each site&apos;s origin port. Prefer{" "}
          <strong>multiple platform sites</strong> (different labels) when apps need separate Hosts. Use Caddy inside
          the instance only for path routing behind <strong>one</strong> origin.
        </p>
        <h2>Quick start (inside the instance)</h2>
        <p>
          Bind Caddy to <span className="font-mono">8080</span> inside the instance, then set that as the site
          origin port in the dashboard. Do not map 80/443 in the container.
        </p>
        <TerminalPreview showLineNumbers lines={[
          "$ docker run -d \\",
          "    --name caddy \\",
          "    --restart unless-stopped \\",
          "    -p 8080:8080 \\",
          "    -v /root/Caddyfile:/etc/caddy/Caddyfile:ro \\",
          "    -v caddy_data:/data \\",
          "    caddy:2",
        ]} />
        <TerminalPreview showLineNumbers language="text" title="Caddyfile" lines={[
          ":8080 {",
          "    encode gzip",
          "    file_server",
          "}",
        ]} />
        <h2>Common patterns</h2>
        <h3>Reverse proxy</h3>
        <TerminalPreview showLineNumbers language="text" lines={[":8080 {", "    reverse_proxy backend:3000", "}"]} />
        <h3>Static site with SPA fallback</h3>
        <TerminalPreview showLineNumbers language="text" lines={[":8080 {", "    root * /srv", "    try_files {path} /index.html", "    file_server", "}"]} />
        <h3>Path-based routing</h3>
        <TerminalPreview showLineNumbers language="text" lines={[
          ":8080 {",
          "    handle /api/* {",
          "        reverse_proxy backend:3000",
          "    }",
          "    handle {",
          "        reverse_proxy frontend:3000",
          "    }",
          "}",
        ]} />
        <h3>WebSocket upgrade</h3>
        <TerminalPreview showLineNumbers language="text" lines={[":8080 {", "    reverse_proxy ws:8080", "}"]} />
        <h3>Load balancing</h3>
        <TerminalPreview showLineNumbers language="text" lines={[
          ":8080 {",
          "    reverse_proxy {",
          "        to backend1:3000 backend2:3000",
          "        health_uri /health",
          "        health_interval 5s",
          "    }",
          "}",
        ]} />
        <h2>TLS and domains</h2>
        <p>
          Leave certificates to the platform edge. A custom domain is attached in the dashboard, not in this
          Caddyfile. If you put your own TLS-terminating proxy in front of the instance, it must speak plain HTTP to
          the platform edge or use a published TCP port instead.
        </p>
        <h2>Troubleshooting</h2>
        <TerminalPreview showLineNumbers lines={[
          "$ docker logs caddy                     # config or upstream errors",
          "$ caddy fmt --overwrite Caddyfile      # validate syntax",
          "$ curl -sI http://127.0.0.1:8080       # test from inside the instance",
        ]} />
        <TryIt title="Caddy is serving your containers">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Start Caddy on port 8080 with the Caddyfile above.</li>
            <li className="pl-2">In Sites, set the web origin to 8080.</li>
            <li className="pl-2">Open the HTTPS URL -- the platform edge terminates TLS and Caddy routes internally.</li>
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
          <li><strong>Hostname</strong> -- lowercase letters, numbers, hyphens (e.g., <code className="font-mono">my-server</code>). Platform and marketing names such as <code className="font-mono">www</code>, <code className="font-mono">docs</code>, and <code className="font-mono">api</code> are reserved.</li>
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
          "$ ssh root@203.0.113.10 -p 22001",
          "  Host:             your-instance",
          "  Public IPv4:      203.0.113.10",
          "  Welcome to the NairaCloud cluster.",
        ]} />

        <details>
          <summary><strong>macOS / Linux</strong> — terminal</summary>
          <TerminalPreview showLineNumbers lines={[
            "$ ssh root@203.0.113.10 -p 22001",
            "# Type 'yes' when asked to trust the host",
            "  Welcome to the NairaCloud cluster.",
          ]} />
        </details>

        <details>
          <summary><strong>Windows</strong> — PowerShell</summary>
          <TerminalPreview showLineNumbers lines={[
            "> ssh root@203.0.113.10 -p 22001",
            "# Type 'yes' when asked to trust the host",
            "  Welcome to the NairaCloud cluster.",
            "",
            "# Or use PuTTY: Host = 203.0.113.10, Port = 22001",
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

        <h2>Step 5 -- Put a site online</h2>
        <p>Your instance is running and reachable. Run a web server on a port inside the instance:</p>
        <TerminalPreview showLineNumbers lines={[
          "$ # On your instance:",
          "$ docker run -d --name site --restart unless-stopped -p 8080:80 nginx:alpine",
          "$ curl http://127.0.0.1:8080",
        ]} />
        <p>
          Then open the instance&apos;s <strong>Networking</strong> tab, set the <span className="font-mono">web</span> site origin port to{" "}
          <span className="font-mono">8080</span>, and open the HTTPS URL shown there. No DNS record or published
          port is required for the platform URL.
        </p>
        <TryIt title="Run your first website">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">SSH into your instance.</li>
            <li className="pl-2">Run: <code className="font-mono">docker run -d --name site -p 8080:80 nginx:alpine</code></li>
            <li className="pl-2">In Sites, set the web origin to 8080 and open the HTTPS URL.</li>
          </ol>
        </TryIt>

        <h2>Next steps</h2>
        <ul>
          <li><a className="text-accent underline underline-offset-2" href="/docs/website-hosting">Host a website</a> -- URLs, origin ports, and custom domains.</li>
          <li><a className="text-accent underline underline-offset-2" href="/docs/deploy-web-app">Deploy a web app</a> -- frontend + backend behind one origin port.</li>
          <li><a className="text-accent underline underline-offset-2" href="/docs/deploy-api">Deploy an API</a> -- HTTP API over the platform edge.</li>
          <li><a className="text-accent underline underline-offset-2" href="/docs/ssh-access">SSH access deep dive</a> -- keys, fingerprints, troubleshooting.</li>
        </ul>
      </>
    ),
  },
];
