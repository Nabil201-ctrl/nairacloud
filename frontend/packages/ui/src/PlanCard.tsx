import { PriceTag } from "./PriceTag";

export type Plan = { id: string; name: string; price: number; cpu: string; ram: string; storage: string; disabled?: boolean; badge?: string };

export function PlanCard({ plan, selected, onSelect }: { plan: Plan; selected?: boolean; onSelect?: (id: string) => void }) {
  return (
    <button
      type="button"
      disabled={plan.disabled}
      onClick={() => onSelect?.(plan.id)}
      className="rounded-md border border-border bg-surface p-5 text-left disabled:cursor-not-allowed disabled:opacity-50"
      style={selected ? { borderColor: "var(--accent)" } : undefined}
    >
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-text">{plan.name}</h3>
        {plan.badge ? <span className="rounded-sm bg-accent px-2 py-0.5 text-xs text-accent-fg">{plan.badge}</span> : null}
      </div>
      <p className="mt-2"><PriceTag amount={plan.price} className="text-lg text-text" /></p>
      <p className="mt-1 text-xs text-text-muted" style={{ fontFamily: "var(--font-mono)" }}>{plan.cpu} · {plan.ram} · {plan.storage}</p>
    </button>
  );
}
