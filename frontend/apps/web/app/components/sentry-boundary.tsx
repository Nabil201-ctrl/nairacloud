"use client";

import { ErrorBoundary } from "@sentry/nextjs";

export function SentryNextJsErrorBoundary(props: { children: React.ReactNode }) {
  return <ErrorBoundary {...props} />;
}

export function SentryClientComponentBoundary(props: { children: React.ReactNode }) {
  return <>{props.children}</>;
}
