"use client";

import { useEffect } from "react";
import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { ErrorState } from "@/components/error-state";

export default function DashboardError({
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
    <div className="mx-auto max-w-2xl py-10">
      <ErrorState
        title="This dashboard page didn’t load"
        error={error}
        fallback="We hit an unexpected error while loading your data. Nothing was changed — try again."
        reference={error.digest ? `Error ${error.digest}` : undefined}
        onRetry={reset}
        action={
          <Link
            href="/dashboard"
            className="press inline-flex h-10 items-center justify-center rounded-md border border-border-secondary px-3.5 text-[13px] font-medium text-text-secondary transition-colors hover:border-border-hover hover:bg-surface hover:text-text"
          >
            Back to overview
          </Link>
        }
      />
      <p className="mt-4 text-sm text-text-muted">
        If it keeps happening,{" "}
        <Link href="/dashboard/support" className="text-text-secondary underline-offset-4 hover:text-text hover:underline">
          send us the reference above
        </Link>
        .
      </p>
    </div>
  );
}
