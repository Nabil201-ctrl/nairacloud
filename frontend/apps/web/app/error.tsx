"use client";

import { useEffect } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { ErrorState } from "@/components/error-state";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-2xl items-center px-5 py-20">
      <div className="w-full">
        <ErrorState
          title="This page didn’t load"
          error={error}
          fallback="We hit an unexpected error while loading this page. Your data is safe — try again."
          reference={error.digest ? `Error ${error.digest}` : undefined}
          onRetry={reset}
          action={
            <Link
              href="/dashboard"
              className="press inline-flex h-10 items-center justify-center rounded-md border border-border-secondary px-3.5 text-[13px] font-medium text-text-secondary transition-colors hover:border-border-hover hover:bg-surface hover:text-text"
            >
              Back to dashboard
            </Link>
          }
        />
        <p className="mt-4 text-center text-sm text-text-muted">
          Still stuck?{" "}
          <Link href="/dashboard/support" className="text-text-secondary underline-offset-4 hover:text-text hover:underline">
            Contact support
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
