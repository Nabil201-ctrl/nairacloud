import { cn } from "@nairacloud/ui";

export type Tone = "accent" | "warn" | "danger" | "info" | "muted";

const TONE: Record<Tone, string> = {
  accent: "border-accent/40 bg-accent/10 text-accent",
  warn: "border-warning/40 bg-warning/10 text-warning",
  danger: "border-danger/40 bg-danger/10 text-danger",
  info: "border-info/40 bg-info/10 text-info",
  muted: "border-border bg-surface text-text-muted",
};







export function Pill({ tone = "muted", children, className }: { tone?: Tone | undefined; children: React.ReactNode; className?: string }) {
  const toneKey = tone ?? "muted";
  const glow = toneKey === "accent" ? "shadow-[0_0_10px_rgba(0,217,160,0.2)]" : toneKey === "danger" ? "shadow-[0_0_10px_rgba(255,51,102,0.2)]" : toneKey === "warn" ? "shadow-[0_0_10px_rgba(255,170,0,0.2)]" : toneKey === "info" ? "shadow-[0_0_10px_rgba(0,170,255,0.2)]" : "";
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider", TONE[toneKey], glow, className)}>{children}</span>;
}

export function StatCard({ label, value, hint, tone = "accent" }: { label: string; value: string; hint?: string; tone?: Tone }) {
  return (
    <div className="rounded-xl border border-border bg-[linear-gradient(145deg,var(--surface)_0%,var(--bg)_100%)] p-6 shadow-sm transition-all hover:border-border-hover">
      <p className="text-sm font-medium text-text-muted mb-2">{label}</p>
      <p className={cn("mt-2 font-mono text-3xl font-bold tabular-nums", tone === "accent" ? "text-text" : tone === "danger" ? "text-danger" : tone === "warn" ? "text-warning" : tone === "info" ? "text-info" : "text-text")}>{value}</p>
      {hint && <p className={cn("mt-2 text-[11px] font-semibold tracking-wide uppercase", tone === "accent" ? "text-accent" : tone === "danger" ? "text-danger" : tone === "warn" ? "text-warning" : "text-text-muted")}>{hint}</p>}
    </div>
  );
}

export function PageHead({ title, sub, actions }: { title: React.ReactNode; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border/40 pb-6 mb-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-text">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-sm text-text-muted leading-relaxed">{sub}</p>}
      </div>
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </div>
  );
}

export function Bar({ pct, tone = "accent" }: { pct: number; tone?: "accent" | "warn" | "danger" }) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-border/50 shadow-inner">
      <div className={cn("h-full rounded-full transition-all duration-500", tone === "danger" ? "bg-danger shadow-[0_0_10px_rgba(255,51,102,0.4)]" : tone === "warn" ? "bg-warning shadow-[0_0_10px_rgba(255,170,0,0.4)]" : "bg-accent shadow-[0_0_10px_rgba(0,217,160,0.4)]")} style={{ width: `${safe}%` }} />
    </div>
  );
}

export function Meter({ label, pct }: { label: string; pct: number }) {
  const tone = pct >= 90 ? "danger" : pct >= 75 ? "warn" : "accent";
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs text-text-muted font-medium">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-text">{Math.round(pct)}%</span>
      </div>
      <Bar pct={pct} tone={tone} />
    </div>
  );
}

/** Responsive table: real <table> on md+ with horizontal overflow scrolling, stacked cards below. */
export function RTable({ head, colSizes, rows }: { head: string[]; colSizes?: string[]; rows: Array<Array<{ v?: React.ReactNode; label?: string }>> }) {
  return (
    <>
      <div className="hidden w-full overflow-x-auto rounded-xl border border-border/60 bg-surface/30 shadow-sm md:block">
        <table className="w-full text-left text-sm min-w-full">
          <thead className="border-b border-border/60 bg-surface/40 whitespace-nowrap">
            <tr>
              {head.map((h, i) => (
                <th key={h} className="px-5 py-4 font-mono text-[11px] font-bold uppercase tracking-wider text-text-muted" style={colSizes?.[i] ? { width: colSizes[i] } : undefined}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40 bg-bg/40">
            {rows.map((r, ri) => (
              <tr key={ri} className="align-middle transition-colors hover:bg-surface-hover/60">
                {r.map((c, ci) => (
                  <td key={ci} className="px-5 py-4 text-text">{c.v ?? c.label}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 md:hidden">
        {rows.map((r, ri) => (
          <div key={ri} className="rounded-xl border border-border/60 bg-surface/30 p-5 shadow-sm space-y-3">
            {r.map((c, ci) => (
              <div key={ci} className="flex items-start justify-between gap-3 text-sm min-w-0">
                <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted pt-0.5">{head[ci]}</span>
                <div className="min-w-0 flex-1 text-right text-text break-words">{c.v ?? c.label}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-text-muted">{label}</span>
      {children}
    </label>
  );
}

export const inputCls = "w-full rounded-md border border-border/60 bg-surface/40 px-4 py-2.5 text-sm text-text placeholder:text-text-muted/50 focus:border-accent focus:bg-surface focus:outline-none focus:ring-1 focus:ring-accent/50 transition-all";
export const btnCls = "press inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm transition-all";
export const btnPrimary = cn(btnCls, "bg-accent font-bold text-accent-fg hover:bg-accent-hover shadow-[0_0_15px_rgba(0,217,160,0.2)]");
export const btnGhost = cn(btnCls, "border border-border/60 bg-surface/30 font-semibold hover:border-border-hover hover:bg-surface");
export const btnDanger = cn(btnCls, "border border-danger/50 bg-danger/5 font-bold text-danger hover:border-danger hover:bg-danger/10 shadow-[0_0_15px_rgba(255,51,102,0.1)]");
