"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import NextError from "next/error";

export default function GlobalError({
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
    <html lang="en">
      <body className="bg-black text-white antialiased">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-5 text-center">
          <h1 className="text-3xl font-semibold tracking-tight">NairaCloud couldn’t start</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            The app hit a critical error before it could load. Try again — if it keeps happening, send us the reference below.
          </p>
          {error.digest ? (
            <code className="mt-4 rounded-sm border border-zinc-800 px-3 py-1.5 font-mono text-xs text-zinc-400">
              Error {error.digest}
            </code>
          ) : null}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-sm bg-white px-6 py-3 text-sm font-semibold text-black"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.assign("/")}
              className="rounded-sm border border-zinc-700 px-6 py-3 text-sm font-medium text-zinc-300"
            >
              Back home
            </button>
          </div>
          <a href="/dashboard/support" className="mt-6 text-xs text-zinc-500 underline-offset-4 hover:text-zinc-300 hover:underline">
            Contact support
          </a>
          <div className="sr-only">
            <NextError statusCode={0} />
          </div>
        </main>
      </body>
    </html>
  );
}
