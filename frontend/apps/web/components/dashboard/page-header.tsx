import type { ReactNode } from "react";
import { cn } from "@nairacloud/ui";

export function PageHeader({
  title,
  description,
  actions,
  meta,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0 space-y-1">
        <h1 className="text-xl font-medium tracking-tight text-white sm:text-2xl">{title}</h1>
        {description ? <p className="text-sm leading-relaxed text-text-muted">{description}</p> : null}
        {meta ? <div className="text-xs text-text-muted">{meta}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
