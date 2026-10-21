# NairaCloud Acceptable Use Policy

**Last updated:** 21 October 2026  
**Applies to:** every instance, every plan, every user on NairaCloud.

This policy is short on purpose. If you break it, your instance is stopped and you are notified by email. Repeat or severe violations result in permanent termination without refund. That is the consequence, stated once.

## What you may do

Run any lawful workload on your instance, for example:

- **Websites and APIs** — a Laravel portfolio, a Django e-commerce API, a Next.js SaaS.
- **Webhooks and bots** — a Paystack webhook listener, a WhatsApp chatbot, a Telegram trading bot.
- **Game servers** — a Minecraft or Valorant server for your community.
- **Chat and realtime** — a Slack clone, a live auction site, a WebSocket notification service.
- **Personal and commercial projects** — your side hustle, your registered business's production backend.
- **Development, staging, production on one instance** — separate them with labels or ports (`dev:3000`, `staging:4000`, `prod:80`); that is fine.
- **Databases, caches, workers** — PostgreSQL, Redis, a Celery worker, a queue consumer.

You own your instance. Configure it, reboot it, reinstall the OS image, run Docker inside it — it is yours within the limits of your plan.

## What you may not do

Do not use NairaCloud for:

| Prohibited | Example |
|------------|---------|
| **Illegal content or activity** | Piracy, fraud, scams, "419" advance-fee schemes, selling controlled substances, child sexual abuse material, terrorism. |
| **Attacks on others** | DDoS, brute-forcing other services, scanning ports you do not own, credential stuffing, phishing pages. |
| **Abusing shared resources** | Bitcoin mining, password cracking, video transcoding farms, or anything that monopolizes CPU/RAM beyond your plan for hours. |
| **Sending spam** | Bulk unsolicited email, buying/selling email lists, using port 25 to blast cold outreach. |
| **Evading security controls** | Disabling the AppArmor profile, breaking out of the container, accessing the host or another tenant's instance. |
| **Reselling hosting as-is** | Offering NairaCloud instances to your customers as "your own cloud" without telling them it is NairaCloud. |

If you are unsure whether something is allowed, email support before you do it.

## Email

Your instance may send transactional email (password resets, order confirmations, notifications your users asked for). It may not send bulk marketing or cold email. Use a dedicated email provider (Mailgun, Postmark, SendGrid, Amazon SES) for newsletters and campaigns.

## Consequences

**First violation:** instance is stopped, you are emailed an explanation, and you have 7 days to fix it.  
**Repeat or severe violation:** instance is terminated without refund, data is deleted, and you are barred from opening new accounts.

Severe means: illegal content, attacks on other people or services, or breaking out of your container. Those get terminated immediately, no warning.

## Reporting abuse

If you see something that breaks this policy, email abuse@nairacloud.xyz with the instance IP, hostname, and what you observed. We will investigate and reply within 48 hours.

By using NairaCloud you agree to this policy.
