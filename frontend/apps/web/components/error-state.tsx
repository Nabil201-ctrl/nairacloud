"use client";

import type { ReactNode } from "react";
import { WarningCircle } from "@phosphor-icons/react";
import { cn } from "@nairacloud/ui";
import { SecondaryButton } from "@/components/dashboard/buttons";
import { errorMessage, errorReference } from "@/lib/errors";

export function ErrorState({
  error,
  message,
  title = "Something went wrong",
  fallback,
  reference,
  onRetry,
  retryLabel = "Try again",
  action,
  className,
}: {
  error?: unknown;
  message?: string;
  title?: string;
  fallback?: string;
  reference?: string | undefined;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  className?: string;
}) {
  const body = message ?? errorMessage(error, fallback);
  const ref = reference ?? errorReference(error);

  return (
    <div role="alert" className={cn("rounded-lg border border-danger/25 bg-danger/5 p-5", className)}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger">
          <WarningCircle size={18} weight="fill" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-text">{title}</p>
          <p className="mt-1 text-sm leading-relaxed text-text-muted">{body}</p>
          {ref ? <p className="mt-2 font-mono text-[11px] text-text-disabled">{ref}</p> : null}
          {(onRetry || action) ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {onRetry ? <SecondaryButton onClick={onRetry}>{retryLabel}</SecondaryButton> : null}
              {action}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
