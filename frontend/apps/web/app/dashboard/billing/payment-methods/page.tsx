"use client";

import { useEffect, useState } from "react";
import { Plus, Trash, CreditCard, Info } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

type PaymentMethod = {
  id: string;
  last4: string;
  cardType: string;
  bank: string | null;
  expMonth: string | null;
  expYear: string | null;
  isDefault: boolean;
  createdAt: string;
};

function brandLabel(cardType: string): string {
  const t = cardType.toLowerCase();
  if (t.includes("visa")) return "Visa";
  if (t.includes("master")) return "Mastercard";
  if (t.includes("verve")) return "Verve";
  return cardType || "Card";
}

function formatExp(month: string | null, year: string | null): string {
  if (!month || !year) return "—";
  const m = month.padStart(2, "0");
  const y = year.length === 4 ? year.slice(-2) : year;
  return `${m}/${y}`;
}

export default function PaymentMethodsPage() {
  const [cards, setCards] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await api().get("/v1/billing/payment-methods") as PaymentMethod[];
      setCards(data ?? []);
    } catch (err) {
      console.error("Failed to load payment methods", err);
      toast.error("Could not load payment methods");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const removeCard = async (id: string) => {
    try {
      await api().del(`/v1/billing/payment-methods/${id}`);
      setCards((prev) => prev.filter((c) => c.id !== id));
      toast.success("Payment method removed");
    } catch {
      toast.error("Remove failed");
    }
    setConfirmId(null);
  };

  return (
    <div className="max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text">Payment Methods</h1>
          <p className="mt-1 text-sm text-text-muted">Cards saved by Paystack when you complete checkout. Full details never reach our servers.</p>
        </div>
        <button type="button" onClick={() => setShowAdd(true)} className="press flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">
          <Plus size={16} weight="bold" /> Add payment method
        </button>
      </div>

      <div className="overflow-hidden rounded-md border border-border/60 bg-surface/30">
        <ul className="divide-y divide-border/40">
          {cards.map((card) => (
            <li key={card.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 hover:bg-surface-hover/30 transition-colors">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-16 items-center justify-center rounded-md border border-border/60 bg-surface text-text-muted">
                  <CreditCard size={24} weight="regular" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text">{brandLabel(card.cardType)} &bull;&bull;&bull;&bull; {card.last4}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-text-muted">Exp {formatExp(card.expMonth, card.expYear)}</span>
                    {card.bank && <span className="text-[11px] text-text-muted">{card.bank}</span>}
                    {card.isDefault && <span className="inline-flex items-center rounded-sm bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">Default</span>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setConfirmId(card.id)} aria-label={`Remove ${brandLabel(card.cardType)} ending in ${card.last4}`} className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger transition-colors"><Trash size={16} /></button>
              </div>
            </li>
          ))}
          {!loading && cards.length === 0 && (
            <li className="px-6 py-8 text-center text-sm text-text-muted">No payment methods yet. Complete a Paystack checkout to save a card.</li>
          )}
          {loading && (
            <li className="px-6 py-8 text-center text-sm text-text-muted">Loading…</li>
          )}
        </ul>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-0" role="presentation">
          <button type="button" aria-label="Close" onClick={() => setShowAdd(false)} className="absolute inset-0 bg-bg/80 backdrop-blur-sm" />
          <div role="dialog" aria-modal="true" aria-label="Add payment method" className="relative w-full max-w-md rounded-md border border-border bg-surface shadow-2xl overflow-hidden">
            <div className="border-b border-border/60 px-6 py-4 bg-surface-hover/20">
              <h2 className="text-lg font-semibold text-text">Add Payment Method</h2>
              <p className="mt-1 text-xs text-text-muted">Cards are tokenized by Paystack during checkout</p>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3 rounded-md bg-accent/5 border border-accent/20 p-4">
                <Info size={20} className="text-accent shrink-0 mt-0.5" />
                <p className="text-[13px] text-text-muted leading-relaxed">
                  We cannot capture card numbers in the dashboard. Pay a new instance invoice or fund your wallet — Paystack stores a reusable authorization on success, and the card appears here automatically.
                </p>
              </div>
            </div>

            <div className="border-t border-border/60 bg-surface-hover/20 px-6 py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
              <button type="button" onClick={() => setShowAdd(false)} className="press rounded-md px-4 py-2 text-sm font-medium text-text-muted hover:text-text transition-colors">Close</button>
              <a href="/dashboard/billing/wallet" className="press inline-flex items-center justify-center rounded-md bg-accent px-5 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Fund wallet</a>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmId !== null}
        title="Remove payment method?"
        body="If this is your default payment method, renewals may fail until another card is saved via checkout."
        confirmLabel="Remove card"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (confirmId) void removeCard(confirmId);
        }}
      />
    </div>
  );
}
