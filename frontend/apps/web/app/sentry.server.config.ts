import * as Sentry from "@sentry/nextjs";

const sentryDsn =
  process.env.SENTRY_DSN ||
  process.env.NEXT_PUBLIC_SENTRY_DSN;

if (sentryDsn) {
  const options: Parameters<typeof Sentry.init>[0] = {
    dsn: sentryDsn,
    environment: process.env.NODE_ENV ?? "development",
    tracesSampleRate: 1.0,
    sendDefaultPii: false,
    integrations: [Sentry.prismaIntegration()],
    beforeSend(event) {
      const req = event.request;
      if (req?.headers) {
        const scrubbed = { ...req.headers };
        for (const key of Object.keys(scrubbed)) {
          if (/authorization|cookie|set-cookie|x-csrf|secret|token/i.test(key)) {
            scrubbed[key] = "[ Scrubbed ]";
          }
        }
        req.headers = scrubbed;
      }
      return event;
    },
  };
  const release = process.env.SENTRY_RELEASE ?? process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
  if (release) options.release = release;
  Sentry.init(options);
}