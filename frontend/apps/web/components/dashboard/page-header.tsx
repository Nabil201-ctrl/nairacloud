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
  eyebrow?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.03em] text-text sm:text-[30px]">{title}</h1>
        {description ? <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-text-muted">{description}</p> : null}
        {meta ? <div className="mt-3 text-xs text-text-muted">{meta}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
