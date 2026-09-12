import { cn } from "./cn";

export type InstanceStatus = "Running" | "Stopped" | "Error" | "Suspended" | "Creating" | "Paused";

const DOT: Record<InstanceStatus, string> = {
  Running: "bg-accent",
  Stopped: "bg-text-muted",
  Error: "bg-danger",
  Suspended: "bg-warning",
  Creating: "bg-info",
  Paused: "bg-warning",
};

export function StatusDot({ status, className }: { status: InstanceStatus; className?: string }) {
  const pulse = status === "Running" || status === "Creating" ? "dot-live" : "";
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", DOT[status], pulse)} />
      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">{status}</span>
    </span>
  );
}
