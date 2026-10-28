"use client";

import * as Sentry from "@sentry/nextjs";
import { browserTracingIntegration, browserProfilingIntegration } from "@sentry/browser";

const release = process.env.NEXT_PUBLIC_SENTRY_RELEASE || process.env.SENTRY_RELEASE;
const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN;

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    ...(release ? { release } : {}),
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    tracesSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? "1.0"),
    tracePropagationTargets: ["localhost", /^https:\/\/api\.nairacloud\.xyz/],
    sendDefaultPii: false,
    integrations: [
      browserTracingIntegration(),
      browserProfilingIntegration(),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
  });
}
