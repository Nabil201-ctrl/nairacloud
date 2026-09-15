"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { formatNaira } from "@nairacloud/ui";
import { PageHead, Pill, RTable, Field, inputCls, btnGhost, btnPrimary } from "@/components/ui";
import { Modal } from "@/components/modal";
import { api } from "@/lib/api";

type Plan = { id: string; slug: string; name: string; description: string; cpu: number; ramMb: number; storageGb: number; priceNgn: number; status: string };

export default function PlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/admin/plans") as Plan[];
        setPlans(data ?? []);
      } catch (err) {
        console.error("Failed to load plans", err);
      }
    };
    void load();
  }, []);

  const [edit, setEdit] = useState<Plan | null>(null);
  const [draft, setDraft] = useState<Plan | null>(null);

  const open = (p: Plan) => {
    setEdit(p);
    setDraft({ ...p });
  };

  const save = async () => {
    if (!edit || !draft) return;
    try {
      await api().patch(`/v1/admin/plans/${edit.id}`, {
        priceNgn: Number(draft.priceNgn) || 0,
        cpu: Number(draft.cpu) || 0,
        ramMb: Number(draft.ramMb) || 1024,
        storageGb: Number(draft.storageGb) || 10,
        status: draft.status,
      });
      toast.success(`${draft.name} plan updated`, { description: "Pricing change applies from next billing cycle." });
      const updated = await api().get("/v1/admin/plans") as Plan[];
      setPlans(updated ?? []);
      setEdit(null);
      setDraft(null);
    } catch (err) {
      toast.error("Plan update failed");
    }
  };

  const toggleLimited = async (p: Plan) => {
    const next = p.status === "LIMITED" ? "ACTIVE" : "LIMITED";
    try {
      await api().patch(`/v1/admin/plans/${p.id}`, { status: next });
      toast.success(`${p.name} → ${next === "LIMITED" ? "LIMITED — waitlist open" : "ACTIVE — waitlist closed"}`);
      const updated = await api().get("/v1/admin/plans") as Plan[];
      setPlans(updated ?? []);
    } catch (err) {
      toast.error("Toggle failed");
    }
  };

  const totalRam = plans.reduce((a, p) => a + p.ramMb, 0);

  return (
    <div className="space-y-6">
      <PageHead title="Plans" sub="Five sizes, priced in naira. LIMITED status drives the customer-facing waitlist banner." />

      <RTable
        head={["Plan", "Price", "vCPU", "RAM", "Storage", "Status", ""]}
        rows={plans.map((p) => [
          { v: <div><p className="font-mono text-sm font-bold text-text">{p.name}</p><p className="text-[11px] font-medium text-text-muted mt-1">{p.description}</p></div> },
          { v: <span className="font-mono text-sm font-bold tabular-nums text-text">{p.priceNgn === 0 ? "Free" : formatNaira(p.priceNgn)}</span> },
          { v: <span className="font-mono text-sm text-text">{p.cpu}</span> },
          { v: <span className="font-mono text-sm text-text">{p.ramMb / 1024} GB</span> },
          { v: <span className="font-mono text-sm text-text">{p.storageGb} GB</span> },
          { v: (
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={p.status === "ACTIVE" ? "accent" : p.status === "LIMITED" ? "warn" : "muted"}>{p.status.toLowerCase()}</Pill>
              <button
                type="button"
                onClick={() => toggleLimited(p)}
                className="press rounded-md border border-border/60 bg-surface/30 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider hover:border-border-hover hover:bg-surface transition-colors"
                title="Toggle limited availability"
              >
                {p.status === "LIMITED" ? "Open seats" : "Limit"}
              </button>
            </div>
          ) },
          { v: <button type="button" onClick={() => open(p)} className="press rounded-md border border-border/60 bg-surface/30 px-4 py-1.5 text-xs font-semibold hover:border-border-hover hover:bg-surface hover:text-accent transition-colors">Edit</button> },
        ])}
      />

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-text-muted mt-4">
        <span className="font-semibold uppercase tracking-wider">TOTAL CAPACITY ALLOCATED: <span className="font-mono font-bold text-text">{totalRam / 1024} GB RAM</span></span>
      </div>

      {draft && edit && (
        <Modal
          open
          title={`Edit ${draft.name}`}
          onClose={() => setEdit(null)}
          footer={
            <>
              <button type="button" onClick={() => setEdit(null)} className={btnGhost}>Cancel</button>
              <button type="button" onClick={save} className={btnPrimary}>Save changes</button>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Price (₦/month)">
              <input type="number" min={0} value={draft.priceNgn} onChange={(e) => setDraft({ ...draft, priceNgn: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="vCPU cores">
              <input type="number" min={0} step={0.5} value={draft.cpu} onChange={(e) => setDraft({ ...draft, cpu: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="RAM (MB)">
              <input type="number" min={512} value={draft.ramMb} onChange={(e) => setDraft({ ...draft, ramMb: Number(e.target.value) })} className={inputCls} />
            </Field>
            <Field label="Storage (GB)">
              <input type="number" min={10} value={draft.storageGb} onChange={(e) => setDraft({ ...draft, storageGb: Number(e.target.value) })} className={inputCls} />
            </Field>
          </div>
          <Field label="Availability">
            <select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as Plan["status"] })} className={inputCls}>
              <option value="ACTIVE">Active — sellable</option>
              <option value="LIMITED">Limited — waitlist banner</option>
              <option value="DISABLED">Disabled — hidden</option>
            </select>
          </Field>
          <p className="text-xs text-text-muted">
            <span className="font-mono">{draft.slug}</span> · change is written to the audit log and reads back from the backend.
          </p>
        </Modal>
      )}
    </div>
  );
}