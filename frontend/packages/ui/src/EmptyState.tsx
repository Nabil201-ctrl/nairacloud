import type { ReactNode } from "react";

export function EmptyState({ title, body, action, icon }: { title: string; body: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border/70 bg-surface/30 px-6 py-16 text-center">
      {icon && <div className="mb-2 text-text-muted/50">{icon}</div>}
      <h3 className="text-sm font-semibold text-text">{title}</h3>
      <p className="max-w-sm text-sm text-text-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
