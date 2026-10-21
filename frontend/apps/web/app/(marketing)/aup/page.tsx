import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Acceptable Use Policy",
  description: "What you may and may not run on NairaCloud — plain English, with consequences.",
  alternates: { canonical: "/aup" },
};

export default function AupPage() {
  return (
    <LegalPage title="Acceptable use policy" updated="21 October 2026">
      <section>
        <h2>Keep it legal and neighborly</h2>
        <p>
          Infrastructure is shared. Anything that degrades it for others, breaks Nigerian law, or puts our
          network reputation at risk is out of bounds. This policy is short on purpose — long policies are not
          read and not obeyed.
        </p>
      </section>

      <section>
        <h2>What you may do</h2>
        <p>Run any lawful workload on your instance, for example:</p>
        <ul>
          <li>
            <strong>Websites and APIs</strong> — a Laravel portfolio, a Django e-commerce API, a Next.js SaaS.
          </li>
          <li>
            <strong>Webhooks and bots</strong> — a Paystack webhook listener, a WhatsApp chatbot, a Telegram
            trading bot.
          </li>
          <li>
            <strong>Game servers</strong> — a Minecraft or Valorant server for your community.
          </li>
          <li>
            <strong>Chat and realtime</strong> — a Slack clone, a live auction site, a WebSocket notification
            service.
          </li>
          <li>
            <strong>Personal and commercial projects</strong> — your side hustle, your registered business&apos;s
            production backend.
          </li>
          <li>
            <strong>Development, staging, production on one instance</strong> — separate them with labels or
            ports (<code>dev:3000</code>, <code>staging:4000</code>, <code>prod:80</code>); that is fine.
          </li>
          <li>
            <strong>Databases, caches, workers</strong> — PostgreSQL, Redis, a Celery worker, a queue consumer.
          </li>
        </ul>
      </section>

      <section>
        <h2>What you may not do</h2>
        <table>
          <thead>
            <tr>
              <th>Prohibited</th>
              <th>Example</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Illegal content or activity</td>
              <td>Piracy, fraud, "419" advance-fee schemes, selling controlled substances, child sexual abuse material, terrorism.</td>
            </tr>
            <tr>
              <td>Attacks on others</td>
              <td>DDoS, brute-forcing other services, scanning ports you do not own, credential stuffing, phishing pages.</td>
            </tr>
            <tr>
              <td>Abusing shared resources</td>
              <td>Bitcoin mining, password cracking, video-transcoding farms — anything that monopolizes CPU or RAM beyond your plan for hours.</td>
            </tr>
            <tr>
              <td>Sending spam</td>
              <td>Bulk unsolicited email, buying/selling email lists, cold outreach via port 25.</td>
            </tr>
            <tr>
              <td>Evading security controls</td>
              <td>Disabling the AppArmor profile, breaking out of the container, accessing the host or another tenant&apos;s instance.</td>
            </tr>
            <tr>
              <td>Reselling hosting as-is</td>
              <td>Offering NairaCloud instances to your customers as "your own cloud" without disclosing it is NairaCloud.</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Email</h2>
        <p>
          Your instance may send transactional email (password resets, order confirmations, notifications your
          users asked for). It may not send bulk marketing or cold email. Use a dedicated email provider (Mailgun,
          Postmark, SendGrid, Amazon SES) for newsletters and campaigns.
        </p>
      </section>

      <section>
        <h2>Consequences — stated once</h2>
        <p>
          <strong>First violation:</strong> your instance is stopped and you are emailed an explanation. You have
          7 days to fix it.
        </p>
        <p>
          <strong>Repeat or severe violation:</strong> your instance is terminated without refund, data is deleted,
          and you are barred from opening new accounts.
        </p>
        <p>
          Severe means illegal content, attacks on other people or services, or breaking out of your container.
          Those are terminated immediately, no warning.
        </p>
      </section>

      <section>
        <h2>Reporting abuse</h2>
        <p>
          If you see something that breaks this policy, email
          <a className="text-accent" href="mailto:abuse@nairacloud.xyz">abuse@nairacloud.xyz</a> with the instance
          IP, hostname, and what you observed. We investigate and reply within 48 hours.
        </p>
        <p>By using NairaCloud you agree to this policy.</p>
      </section>
    </LegalPage>
  );
}
