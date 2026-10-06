"use client";

import { cn } from "@nairacloud/ui";

export type HealthService = {
  name: string;
  image?: string;
  state: string;
  status: string;
  healthy: boolean;
};

export type HealthInstance = {
  instanceId: string;
  hostname: string;
  instanceStatus?: string;
  status: string;
  running: boolean;
  dockerAvailable: boolean;
  services: HealthService[];
  runningServices: number;
  totalServices: number;
  checkedAt?: number;
  message?: string;
};

export type FleetHealth = {
  summary: {
    instances: number;
    healthy: number;
    degraded: number;
    down: number;
    runningServices: number;
    totalServices: number;
  };
  instances: HealthInstance[];
};

function tone(status: string): "ok" | "warn" | "bad" | "muted" {
  if (status === "healthy") return "ok";
  if (status === "degraded") return "warn";
  if (status === "down") return "bad";
  return "muted";
}

function Dot({ status }: { status: string }) {
  const t = tone(status);
  return (
    <span
      className={cn(
        "inline-block h-2 w-2 rounded-full",
        t === "ok" && "bg-accent",
        t === "warn" && "bg-warning",
        t === "bad" && "bg-danger",
        t === "muted" && "bg-text-muted",
      )}
      aria-hidden
    />
  );
}

function statusLabel(status: string): string {
  if (status === "healthy") return "Healthy";
  if (status === "degraded") return "Degraded";
  if (status === "down") return "Down";
  return status;
}

/** Replaces the decorative Live instances ring with real cluster service health. */
export function ServiceHealthPanel({
  health,
  loading,
  className,
}: {
  health: FleetHealth | null;
  loading?: boolean;
  className?: string;
}) {
  if (loading && !health) {
    return (
      <div className={cn("flex h-40 items-center justify-center text-[12px] text-text-muted", className)}>
        Checking cluster health…
      </div>
    );
  }

  if (!health || health.instances.length === 0) {
    return (
      <div className={cn("flex h-40 flex-col items-center justify-center gap-1 text-center", className)}>
        <p className="text-[13px] font-medium text-white">No instances</p>
        <p className="text-[12px] text-text-muted">Deploy an instance to see service health.</p>
      </div>
    );
  }

  const { summary } = health;
  const headline =
    summary.down > 0
      ? `${summary.down} down`
      : summary.degraded > 0
        ? `${summary.degraded} degraded`
        : "All healthy";

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[22px] font-medium tracking-tight text-white">{headline}</p>
          <p className="mt-0.5 text-[12px] text-text-muted">
            {summary.runningServices}/{summary.totalServices} services running · {summary.instances} instance
            {summary.instances === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-[11px] text-text-muted">
          <span className="flex items-center gap-1.5">
            <Dot status="healthy" /> {summary.healthy} ok
          </span>
          <span className="flex items-center gap-1.5">
            <Dot status="degraded" /> {summary.degraded} degraded
          </span>
          <span className="flex items-center gap-1.5">
            <Dot status="down" /> {summary.down} down
          </span>
        </div>
      </div>

      <ul className="max-h-52 space-y-3 overflow-y-auto pr-1">
        {health.instances.map((inst) => (
          <li key={inst.instanceId} className="rounded-md border border-border-faint bg-bg/40 px-3 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-[13px] text-white">{inst.hostname}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-text-muted">
                  <Dot status={inst.status} />
                  {statusLabel(inst.status)}
                  {inst.message ? ` · ${inst.message}` : ""}
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-text-secondary">
                {inst.runningServices}/{inst.totalServices}
              </span>
            </div>
            {inst.services.length > 0 ? (
              <ul className="mt-2 space-y-1 border-t border-border-faint pt-2">
                {inst.services.slice(0, 8).map((svc) => (
                  <li key={svc.name} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-text-secondary">
                      <Dot status={svc.healthy ? "healthy" : "down"} />
                      <span className="truncate font-mono">{svc.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-text-muted">{svc.state}</span>
                  </li>
                ))}
                {inst.services.length > 8 ? (
                  <li className="text-[11px] text-text-muted">+{inst.services.length - 8} more</li>
                ) : null}
              </ul>
            ) : (
              <p className="mt-2 text-[11px] text-text-muted">
                {inst.dockerAvailable === false
                  ? "No nested Docker services detected"
                  : "No services deployed yet"}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
