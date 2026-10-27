"use client";

import * as Sentry from "@sentry/nextjs";

const sentryDsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN ||
  process.env.SENTRY_DSN ||
  "https://bee4be58e8751401a7d63b52b8dc7e66@o4511003310489600.ingest.us.sentry.io/4512303567863808";

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0.05,
    replaysOnErrorSampleRate: 1.0,
    // Keep Sentry headers off Next.js RSC/flight same-origin fetches.
    tracePropagationTargets: [/^https:\/\/api\.nairacloud\.xyz/],
    integrations: [
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
      Sentry.consoleIntegration(),
    ],
  });
}
