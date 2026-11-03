const isBuild = process.env.NEXT_PHASE === "phase-production-build";

let sentryModule: typeof import("@sentry/nextjs") | null = null;
function getSentry() {
  if (!sentryModule && !isBuild) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    sentryModule = require("@sentry/nextjs");
  }
  return sentryModule;
}

export async function register() {
  if (isBuild) return;
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = (err: Error, ...args: unknown[]) => {
  const Sentry = getSentry();
  if (Sentry) {
    (Sentry.captureRequestError as (...a: unknown[]) => void)(err, ...args);
  }
};
