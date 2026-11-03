"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowsClockwise, CaretRight, CheckCircle, Warning } from "@phosphor-icons/react";
import { cn, formatNaira } from "@nairacloud/ui";
import {
  getPricingQuote,
  type PricingQuoteInput,
  type PricingQuoteResult,
} from "@/lib/public";

type FieldProps = {
  label: string;
  hint?: string;
  value: number;
  suffix: string;
  step?: number;
  max?: number;
  onChange: (value: number) => void;
};

function NumberField({ label, hint, value, suffix, step = 1, max, onChange }: FieldProps) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-text">{label}</span>
        {hint && <span className="font-mono text-[11px] text-text-muted">{hint}</span>}
      </span>
      <span className="mt-2 flex items-center overflow-hidden rounded-lg border border-border bg-surface focus-within:border-accent/60">
        <input
          type="number"
          min={0}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => {
            const next = Number(event.target.value);
            onChange(Number.isFinite(next) ? Math.max(0, next) : 0);
          }}
          className="w-full bg-transparent px-3 py-2.5 font-mono text-sm tabular-nums text-text outline-none"
        />
        <span className="border-l border-border px-3 py-2.5 font-mono text-[11px] uppercase tracking-wider text-text-muted">
          {suffix}
        </span>
      </span>
    </label>
  );
}

const USER_PRESETS = [25, 100, 500, 2_000];

const DIMENSIONS: Array<{
  key: "activeUsers" | "trafficGb" | "cpu" | "ramGb" | "storageGb";
  label: string;
}> = [
  { key: "activeUsers", label: "Active users" },
  { key: "trafficGb", label: "Traffic" },
  { key: "cpu", label: "vCPU" },
  { key: "ramGb", label: "RAM" },
  { key: "storageGb", label: "Storage" },
];

const QUANTITY_FORMAT: Intl.NumberFormat = new Intl.NumberFormat("en-NG", {
  maximumFractionDigits: 2,
});

function formatQuantity(value: number): string {
  return QUANTITY_FORMAT.format(value);
}

export function PricingCalculator() {
  const [activeUsers, setActiveUsers] = useState(100);
  const [trafficGb, setTrafficGb] = useState(200);
  const [cpu, setCpu] = useState(2);
  const [ramGb, setRamGb] = useState(2);
  const [storageGb, setStorageGb] = useState(40);
  const [quote, setQuote] = useState<PricingQuoteResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const input = useMemo<PricingQuoteInput>(
    () => ({ activeUsers, trafficGb, cpu, ramGb, storageGb }),
    [activeUsers, trafficGb, cpu, ramGb, storageGb],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setFailed(false);
      getPricingQuote(input, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          setQuote(result);
          setFailed(result === null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input]);

  const included = quote?.quote.included;
  const overage = quote?.quote.overage;
  const hasOverage = overage ? DIMENSIONS.some((dimension) => overage[dimension.key] > 0) : false;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="grid gap-px bg-border lg:grid-cols-[1.05fr_0.95fr]">
        <div className="bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted">
                Workload estimate
              </p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-text">
                Start with your users
              </h3>
            </div>
            <span className="inline-flex items-center gap-2 rounded-md bg-surface px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-text-muted">
              <ArrowsClockwise className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden />
              {loading ? "Pricing" : "Live"}
            </span>
          </div>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-text-muted">
            Tell us how many people use your app and how much it moves. We map that to the
            smallest plan that fits, then add any metered overage.
          </p>

          <div className="mt-6">
            <NumberField
              label="Monthly active users"
              hint="People, not page views"
              value={activeUsers}
              suffix="users"
              step={10}
              max={10_000_000}
              onChange={setActiveUsers}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {USER_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setActiveUsers(preset)}
                  className={cn(
                    "press rounded-md border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors",
                    activeUsers === preset
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-border bg-surface/40 text-text-muted hover:border-accent/40 hover:text-accent",
                  )}
                >
                  {preset.toLocaleString("en-NG")}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Traffic"
              hint="Per month"
              value={trafficGb}
              suffix="GB"
              step={10}
              max={1_000_000}
              onChange={setTrafficGb}
            />
            <NumberField
              label="Storage"
              hint="NVMe"
              value={storageGb}
              suffix="GB"
              step={5}
              max={100_000}
              onChange={setStorageGb}
            />
            <NumberField
              label="vCPU"
              hint="Compute"
              value={cpu}
              suffix="cores"
              step={0.5}
              max={256}
              onChange={setCpu}
            />
            <NumberField
              label="RAM"
              hint="Memory"
              value={ramGb}
              suffix="GB"
              step={0.5}
              max={4096}
              onChange={setRamGb}
            />
          </div>

          <p className="mt-5 border-t border-border-subtle pt-4 text-[12px] leading-relaxed text-text-muted">
            Final invoices use measured usage. This estimator assumes a full month at the levels
            above; it is not a quote until you check out.
          </p>
        </div>

        <div className="flex flex-col bg-surface/30 p-6 sm:p-8">
          {failed || !quote ? (
            <div className="flex flex-1 flex-col items-start justify-center">
              <Warning className="h-6 w-6 text-warning" aria-hidden />
              <p className="mt-3 text-sm font-medium text-text">Live pricing is unavailable</p>
              <p className="mt-1 text-sm leading-relaxed text-text-muted">
                The estimator could not reach the pricing service. The plan grid above still shows
                the base monthly prices.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted">
                    {quote.quote.recommended ? "Recommended plan" : "Selected plan"}
                  </p>
                  <p className="mt-1 text-lg font-semibold tracking-tight text-text">
                    {quote.quote.plan.name}
                  </p>
                </div>
                <span className="rounded-md bg-accent/10 px-2 py-1 font-mono text-[11px] uppercase tracking-wider text-accent">
                  {quote.quote.fits.provisionable ? "Fits" : "Needs review"}
                </span>
              </div>

              <p className="mt-5 flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-4xl font-semibold tracking-tight text-text">
                  {formatNaira(quote.quote.totalNgn)}
                </span>
                <span className="text-sm text-text-muted">/month</span>
              </p>
              <p className="mt-1 text-sm text-text-muted">
                ≈ {formatNaira(quote.quote.effectivePerUserNgn)} per active user
              </p>

              <dl className="mt-6 space-y-2 border-t border-border-subtle pt-4 text-sm">
                {quote.quote.lines.map((line) => (
                  <div key={line.code} className="flex items-baseline justify-between gap-3">
                    <dt className="text-text-secondary">
                      {line.label}
                      {line.quantity > 0 && line.code !== "base" && (
                        <span className="ml-1.5 font-mono text-[11px] text-text-muted">
                          {formatQuantity(line.quantity)} × {formatNaira(line.unitPriceNgn)}
                        </span>
                      )}
                    </dt>
                    <dd className="shrink-0 font-mono text-sm tabular-nums text-text">
                      {formatNaira(line.amountNgn)}
                    </dd>
                  </div>
                ))}
              </dl>

              {included && (
                <div className="mt-5 rounded-lg border border-border-subtle bg-card/60 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">
                    Included in the base
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-text-secondary">
                    <span>{formatQuantity(included.activeUsers)} users</span>
                    <span aria-hidden>·</span>
                    <span>{formatQuantity(included.trafficGb)} GB traffic</span>
                    <span aria-hidden>·</span>
                    <span>{formatQuantity(included.cpu)} vCPU</span>
                    <span aria-hidden>·</span>
                    <span>{formatQuantity(included.ramGb)} GB RAM</span>
                    <span aria-hidden>·</span>
                    <span>{formatQuantity(included.storageGb)} GB storage</span>
                  </div>
                </div>
              )}

              {hasOverage && (
                <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-text-muted">
                  <CaretRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
                  The line items above are metered: your invoice follows what you actually use.
                </p>
              )}

              {quote.quote.warnings.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {quote.quote.warnings.map((warning) => (
                    <li
                      key={warning}
                      className="flex items-start gap-2 text-[12px] leading-relaxed text-text-muted"
                    >
                      <Warning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                      {warning}
                    </li>
                  ))}
                </ul>
              )}

              {quote.quote.alternatives.length > 0 && (
                <div className="mt-auto border-t border-border-subtle pt-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-text-muted">
                    Other plans
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {quote.quote.alternatives.map((alternative) => (
                      <li
                        key={alternative.planId}
                        className="flex items-baseline justify-between gap-3 text-[13px]"
                      >
                        <span className="flex items-center gap-1.5 text-text-secondary">
                          <CheckCircle className="h-3.5 w-3.5 text-text-muted" aria-hidden />
                          {alternative.name}
                        </span>
                        <span className="font-mono tabular-nums text-text-muted">
                          {formatNaira(alternative.totalNgn)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
