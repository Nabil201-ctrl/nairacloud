import * as Sentry from "@sentry/nextjs";

const sentryDsn =
  process.env.SENTRY_DSN ||
  process.env.NEXT_PUBLIC_SENTRY_DSN;

if (sentryDsn) {
  const options: Parameters<typeof Sentry.init>[0] = {
    dsn: sentryDsn,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: 0.0,
    sendDefaultPii: false,
  };
  const release = process.env.SENTRY_RELEASE ?? process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  if (release) options.release = release;
  Sentry.init(options);
}