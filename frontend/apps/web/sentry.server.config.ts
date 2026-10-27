import * as Sentry from "@sentry/nextjs";

const sentryDsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;

if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development",
    release: process.env.SENTRY_RELEASE || process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? "0.1"),
    sendDefaultPii: false,
    beforeSend(event) {
      const req = event.request;
      if (req?.headers) {
        const scrubbed = { ...req.headers };
        for (const key of Object.keys(scrubbed)) {
          if (/authorization|cookie|set-cookie|x-csrf|secret|token/i.test(key)) {
            scrubbed[key] = "[Scrubbed]";
          }
        }
        req.headers = scrubbed;
      }
      return event;
    },
  });
}
