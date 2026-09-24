import type { ReactNode } from "react";
import { TerminalPreview } from "@nairacloud/ui";

export type DocSection = { slug: string; title: string; description: string; body: ReactNode };

const splash = (text: string) => `root@your-server:~# ` + text;

function TryIt({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mt-10 rounded-md border border-accent/40 bg-accent/5 p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent">Practical — try it now</p>
      <h3 className="mt-2 text-lg font-bold tracking-tight text-text">{title ?? "Walk through it yourself"}</h3>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-text-muted">{children}</div>
    </div>
  );
}

export const DOCS: DocSection[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    description: "The first ten minutes with NairaCloud — accounts, plans, and your first server.",
    body: (
      <>
        <h2>What NairaCloud is</h2>
        <p>NairaCloud rents you a little server in the cloud, priced in naira and paid through Paystack. No dollar card, no forex math, no surprise bank conversions — what the pricing page says is what your card pays.</p>
        <ul>
          <li>Your server (we call it an <em>instance</em>) runs Ubuntu 22.04, Ubuntu 24.04, or Debian 12.</li>
          <li>Every instance gets its own public IP and root access over SSH.</li>
          <li>You pay per month, and moving plans mid-month only charges you for the difference.</li>
        </ul>
        <h2>Create an account</h2>
        <p>Sign up with an email and a password of at least eight characters, with a letter and a number. We email you a six-digit code to confirm the address. From then on, one Paystack card can pay for every server you run.</p>
        <h2>Your first deploy</h2>
        <p>Go to the dashboard and pick <span className="font-mono">Deploy Instance</span>. You choose a plan, an operating system, an SSH key, and a name for your server. The whole flow is five short steps and takes about a minute.</p>
        <ul>
          <li>Add your SSH key before you deploy — the wizard can make one for you, or you can paste in your own.</li>
          <li>The FREE plan is for trying things out. Production work belongs on STARTER and up.</li>
          <li>You are charged the moment provisioning begins.</li>
        </ul>
        <TryIt title="Get a real website running in 5 minutes">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Deploy your first instance (STARTER is fine).</li>
            <li className="pl-2">Open the instance, copy the one-line SSH command, and run it in your terminal.</li>
            <li className="pl-2">Paste these three commands, one at a time:</li>
          </ol>
          <TerminalPreview lines={[
            "$ apt update && apt install -y nginx",
            "$ systemctl enable --now nginx",
            "$ hostname -I",
          ]} />
          <p>Open the IP shown at the end in your browser — that is your own server, live on the internet.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "creating-an-instance",
    title: "Creating an instance",
    description: "Plan, OS, key, name, review — the deploy flow end to end.",
    body: (
      <>
        <h2>The five steps</h2>
        <ol>
          <li><strong>Plan</strong> — STARTER for websites, BASIC for bots and backends, STANDARD for production, PRO for heavy loads.</li>
          <li><strong>Operating system</strong> — Ubuntu 24.04, Ubuntu 22.04, or Debian 12.</li>
          <li><strong>SSH key</strong> — pick an existing key, let us generate one, or paste your own. Keep the private half safe; we never store it.</li>
          <li><strong>Name</strong> — lowercase letters, digits, and hyphens only, starting with a letter, 3–63 characters. This is how you'll spot it in the dashboard.</li>
          <li><strong>Review</strong> — spec, price, and total due, shown one last time. Confirm and provisioning begins.</li>
        </ol>
        <h2>What provisioning means</h2>
        <p>We grab hardware, write the disk, boot the system, and open the network. The wizard plays a live checklist; most servers are reachable within a couple of minutes. You get:</p>
        <ul>
          <li>A public IP — <span className="font-mono">102.89.x.x</span> — reachable over SSH on the port shown in the dashboard.</li>
          <li>Root access with your key.</li>
          <li>40GB–320GB of SSD, depending on plan.</li>
        </ul>
        <h2>Start, stop, rebuild, delete</h2>
        <ul>
          <li><strong>Stop</strong> — turns the machine off cleanly. Your files and your IP are kept; the monthly charge pauses.</li>
          <li><strong>Start</strong> — turns it back on. Same IP, same files.</li>
          <li><strong>Rebuild</strong> — wipes the disk and installs the system again. Your <strong>IP stays the same</strong>, and so does your SSH key.</li>
          <li><strong>Delete</strong> — removes the server for good. You must type its name to confirm. A new server later gets a new IP.</li>
        </ul>
        <TryIt title="Deploy a server you can actually use">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Choose Ubuntu 24.04 and let the wizard generate an SSH key for you.</li>
            <li className="pl-2">Name it <span className="font-mono">my-site</span> and confirm. Watch the checklist tick off.</li>
            <li className="pl-2">When it says Ready, copy the SSH command from the instance page and run:</li>
          </ol>
          <TerminalPreview lines={["$ ssh root@102.89.13.22 -p 22000", splash("whoami"), "root"]} />
          <p>You are now inside your own server. Type <span className="font-mono">exit</span> to close the connection — it stays running without you.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "ssh-access",
    title: "SSH access",
    description: "Keys, fingerprints, and the one-liner into your box.",
    body: (
      <>
        <h2>What SSH is</h2>
        <p>SSH is the safe way to get into your server from your laptop. Instead of a password, you use a <em>key</em> — a pair of files: one public (yours to share, we keep it) and one private (never leaves your machine).</p>
        <h2>Adding an SSH key</h2>
        <p>Under <strong>SSH Keys</strong> in the dashboard, choose <strong>Auto-generate</strong> to create a brand-new keypair in your browser. Download the private key once — we only store the public half. You can also paste in an existing public key (a file ending in <span className="font-mono">.pub</span>).</p>
        <TerminalPreview lines={["# Optional: make your own key instead", "$ ssh-keygen -t ed25519 -C you@nairacloud", "$ cat ~/.ssh/id_ed25519.pub", splash("ssh-ed25519 AAAAC3NzaC1lZD… you@nairacloud")]} />
        <h2>Connecting</h2>
        <p>Open your instance's page and copy the connect line — it includes the exact port. Run it from the machine holding the private key.</p>
        <TerminalPreview lines={["$ ssh root@102.89.13.22 -p 22000", "Welcome to Ubuntu 24.04 LTS (GNU/Linux 5.15.0-91 x86_64)"]} />
        <h2>Common problems</h2>
        <ul>
          <li><strong>Permission denied</strong> — your private key is missing or locked. Make sure you're running the connect line from the machine that holds it.</li>
          <li><strong>Connection refused</strong> — two easy checks: the server is running, and you used the exact port from the dashboard.</li>
          <li><strong>Lost your private key?</strong> Rebuilding keeps the same key, so it won't help. You'd delete the server and create a fresh one with a new key (you get a new IP).</li>
        </ul>
        <h2>Console</h2>
        <p>Every instance has a browser console as a fallback when your network blocks SSH.</p>
        <TryIt title="Connect for real, end to end">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Auto-generate a key under <strong>SSH Keys</strong> and download the private file.</li>
            <li className="pl-2">Deploy an instance with that key.</li>
            <li className="pl-2">From the instance page, copy the SSH command and run it. On first connect, type <span className="font-mono">yes</span> when asked to trust the host.</li>
          </ol>
          <TerminalPreview lines={["$ ssh root@102.89.13.22 -p 22000", "Welcome to Ubuntu 24.04 LTS (GNU/Linux 5.15.0-91 x86_64)", splash("uname -a")]} />
          <p>That welcome message means it worked. Now try <span className="font-mono">reboot</span> — the machine restarts and your IP does not change.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "networking-firewall",
    title: "Networking & firewall",
    description: "Your public IP, the ports we open, and pointing a domain at your server.",
    body: (
      <>
        <h2>Your public IP</h2>
        <p>Think of your IP as your server's address on the internet. Every instance ships with one, and it stays the same across start, stop, and even rebuild. It only changes when you delete the server and make a new one.</p>
        <h2>Firewall defaults</h2>
        <p>New servers start with SSH open to the world and everything else closed. You can open extra ports from the Networking tab in the dashboard; rules apply within a minute.</p>
        <ul>
          <li>Port 25 (SMTP) is blocked on every plan — for sending email at scale use <span className="font-mono">SendGrid</span>, <span className="font-mono">Postmark</span>, or <span className="font-mono">SES</span>.</li>
          <li>ICMP is allowed, so <span className="font-mono">ping</span> and traceroute work.</li>
          <li>IPv6 is on the roadmap; until then egress uses NAT, which keeps things simple.</li>
        </ul>
        <h2>Point a domain at your server</h2>
        <p>At your registrar, create an <strong>A record</strong> with your domain name and your server's IP as the value. Changes usually apply within minutes to an hour.</p>
        <TryIt title="Open a port, then put your domain on it">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">In the Networking tab, open port <span className="font-mono">8080</span>.</li>
            <li className="pl-2">SSH in and run a quick test server:</li>
          </ol>
          <TerminalPreview lines={["$ python3 -m http.server 8080"]} />
          <p>Visit <span className="font-mono">http://102.89.13.22:8080</span> in your browser — you should see a file listing.</p>
          <ol className="list-decimal space-y-1 pl-1" start={3}>
            <li className="pl-2">At your registrar, add an A record: name <span className="font-mono">example.com</span>, value <span className="font-mono">102.89.13.22</span>.</li>
          </ol>
          <TerminalPreview lines={["$ ping example.com", "PING example.com (102.89.13.22) 56(84) bytes of data."]} />
          <p>Once it answers with your IP, the internet can find your server by name.</p>
        </TryIt>
      </>
    ),
  },
  {
    slug: "billing-subscriptions",
    title: "Billing & subscriptions",
    description: "Naira pricing, Paystack cards, mid-month plan changes, and the grace window.",
    body: (
      <>
        <h2>How you're charged</h2>
        <ul>
          <li>Prices are per server, per month, in naira. Currency conversion is the card network's problem, never yours.</li>
          <li>You're charged the moment provisioning starts; the card on file is billed via Paystack.</li>
          <li>Move to a bigger or smaller plan mid-month and we split the difference — you only pay or save the difference until the next billing day.</li>
        </ul>
        <h2>Subscriptions</h2>
        <p>Billing → Subscriptions lists one subscription per server. Change plans there; cancellations switch billing off at the end of the paid period.</p>
        <h2>If a payment fails</h2>
        <p>You get a three-day grace window. A banner appears on the dashboard, you update your card in one place, and your servers keep running. After the window, servers suspend; nothing is deleted for another fourteen days.</p>
        <h2>Invoices</h2>
        <p>Every charge produces a naira invoice under Billing → Invoices, downloadable as a PDF.</p>
        <TryIt title="Follow a real billing cycle">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Deploy a STARTER server (₦2,900/mo, say) and watch the invoice arrive in your email.</li>
            <li className="pl-2">Ten days in, move up to BASIC (₦7,900/mo). We charge the difference for the remaining ~20 days — only ₦2,778 or so, not the full upgrade price.</li>
            <li className="pl-2">Next month's bill is the plain full price. Stop the server and the charge pauses; delete it and billing ends.</li>
          </ol>
          <TerminalPreview lines={["Invoice NC-2026-00042", "STARTER — my-site   ₦2,900.00", "Paid on 12 Jun 2026"]} />
          <p>Every step shows up in email and in Billing → Invoices, so you always know where your naira went.</p>
        </TryIt>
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
        <p>Create API keys under <em>API &amp; Keys</em>. The key is shown once, right at creation, and starts with <span className="font-mono">ncak_</span> so you can spot it in logs. The current scope is <span className="font-mono">maintain</span> — the same reach as the dashboard.</p>
        <h2>Sending a request</h2>
        <p>Every endpoint lives under <span className="font-mono">https://api.nairacloud.xyz</span>. Send your key in the <span className="font-mono">Authorization</span> header:</p>
        <TerminalPreview lines={['$ curl -s https://api.nairacloud.xyz/v1/instances \\', '    -H "Authorization: Bearer ncak_…"']} />
        <p>Every response is JSON. Errors carry a stable machine code on <span className="font-mono">code</span> and a plain-English sentence on <span className="font-mono">message</span>.</p>
        <h2>Lifecycle</h2>
        <ul>
          <li><span className="font-mono">POST /v1/instances</span> — deploy (plan, os, key, name).</li>
          <li><span className="font-mono">GET /v1/instances</span> — list. Each server: id, name, status, ip, plan, region.</li>
          <li><span className="font-mono">POST /v1/instances/:id/start | /stop | /rebuild</span> — lifecycle. Rebuild keeps the same IP.</li>
          <li><span className="font-mono">DELETE /v1/instances/:id</span> — delete after confirmation.</li>
        </ul>
        <TryIt title="Drive a server from start to finish with curl">
          <ol className="list-decimal space-y-1 pl-1">
            <li className="pl-2">Make a key under API &amp; Keys, then deploy:</li>
          </ol>
          <TerminalPreview lines={['$ curl -s https://api.nairacloud.xyz/v1/instances \\', '    -H "Authorization: Bearer ncak_…" \\', '    -H "Content-Type: application/json" \\', '    -d \'{"plan":"starter","os":"ubuntu-24.04","sshKeyId":"key_…","hostname":"api-bot"}\'']} />
          <ol className="list-decimal space-y-1 pl-1" start={2}>
            <li className="pl-2">List your servers, reboot one, rebuild it (same IP!), then delete it:</li>
          </ol>
          <TerminalPreview lines={['$ curl -s -X POST https://api.nairacloud.xyz/v1/instances/<id>/rebuild \\', '    -H "Authorization: Bearer ncak_…" \\', '    -d \'{"image":"ubuntu-24.04"}\'', '$ curl -s -X DELETE https://api.nairacloud.xyz/v1/instances/<id> \\', '    -H "Authorization: Bearer ncak_…"']} />
          <p>That is the whole loop — deploy, use, destroy — all scriptable.</p>
        </TryIt>
      </>
    ),
  },
];