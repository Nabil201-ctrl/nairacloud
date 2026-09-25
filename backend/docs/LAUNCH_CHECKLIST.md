# Launch checklist

- [ ] JWT secrets and `AGENT_HMAC_SECRET` rotated off `.env.example` values
- [ ] `COOKIE_SECURE=true` behind HTTPS
- [ ] `CORS_ORIGINS` locked to production SPA origins
- [ ] Paystack live keys + webhook URL `https://api.nairacloud.xyz/v1/billing/webhooks/paystack` verified
- [ ] Seed admin password changed
- [ ] NODE-01 and NODE-02 agents registered, heartbeats green
- [ ] Scheduler `NO_CAPACITY` path tested (waitlist, not silent queue)
- [ ] Free plan and paid checkout both provision
- [ ] Failed renewal enters GRACE then SUSPENDED (instance stopped)
- [ ] `/docs` disabled or basic-auth’d in production if you do not want it public
- [ ] Nightly `mongodump` / Atlas backups to off-node object storage
- [ ] Sentry DSN + Prometheus scrape of `/metrics`
- [ ] SMTP 25 blocked on customer containers (agent iptables rule active on NODE-01/NODE-02)
- [ ] Abuse scan producing cases and admin resolve actions verified end to end
- [ ] Rate limits observed on `/v1/auth/*` and `POST /v1/instances`
- [ ] OpenAPI consumed by the frontend client generator
