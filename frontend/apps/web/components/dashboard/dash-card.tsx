import type { ReactNode } from "react";
import { cn } from "@nairacloud/ui";

export function DashCard({
  children,
  className,
  padding = true,
  variant = "card",
}: {
  children: ReactNode;
  className?: string;
  padding?: boolean;
  variant?: "card" | "surface" | "panel";
}) {
  return (
    <div
      className={cn(
        "min-w-0 max-w-full overflow-hidden rounded-md border border-border-subtle transition-colors duration-150 hover:border-border",
        variant === "card" && "bg-card",
        variant === "surface" && "bg-surface",
        variant === "panel" && "bg-main",
        padding && "p-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ChartCard({
  title,
  metric,
  controls,
  children,
  className,
}: {
  title: string;
  metric?: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <DashCard className={cn("flex flex-col gap-4", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-text-secondary">{title}</p>
          {metric != null ? (
            <div className="text-2xl font-medium tracking-tight text-white tabular-nums">{metric}</div>
          ) : null}
        </div>
        {controls ? <div className="shrink-0">{controls}</div> : null}
      </div>
      {children}
    </DashCard>
  );
}
