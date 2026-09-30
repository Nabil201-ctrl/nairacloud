# NairaCloud Waitlist

Standalone early-access waitlist landing page for NairaCloud.

## Local development

```bash
cd waitlist
cp .env.example .env.local   # set DATABASE_URL
npm install
npm run dev
```

Open [http://localhost:3010](http://localhost:3010).

## Environment

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | MongoDB connection string (uses `marketing_waitlist` collection) |
| `WAITLIST_ADMIN_KEY` | No | Secret for `GET /api/waitlist?key=...` export |
| `NEXT_PUBLIC_SITE_URL` | No | Canonical site URL for metadata |

## Deploy

```bash
vercel --prod --token "$VERCEL_TOKEN"
```
