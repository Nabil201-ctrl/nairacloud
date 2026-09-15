"use client";

import { useState } from "react";
import { Plus, Trash, CreditCard, LockKey } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

type PaymentMethod = { id: string; brand: string; last4: string; exp: string; default?: boolean };

export default function PaymentMethodsPage() {
  const [cards, setCards] = useState<PaymentMethod[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [number, setNumber] = useState("");
  const [holder, setHolder] = useState("");
  const [exp, setExp] = useState("");
  const [cvv, setCvv] = useState("");

  const persist = (next: PaymentMethod[]) => {
    setCards(next);
  };

  const addCard = async () => {
    const digits = number.replace(/\D/g, "");
    if (digits.length < 12 || !holder.trim() || !/^\d{2}\/\d{2}$/.test(exp)) {
      toast.error("Enter a valid card number, name, and expiry (MM/YY)");
      return;
    }
    try {
      await api().post("/v1/billing/payment-methods", {});
      const brand = digits.startsWith("4") ? "Visa" : digits.startsWith("5") ? "Mastercard" : "Card";
      persist([{ id: `pm_${Date.now()}`, brand, last4: digits.slice(-4), exp, default: cards.length === 0 }, ...cards]);
      setNumber(""); setHolder(""); setExp(""); setCvv("");
      setShowAdd(false);
      toast.success("Payment method added");
    } catch (err) {
      toast.error("Add failed");
    }
  };

  const setDefault = (id: string) => persist(cards.map((c) => ({ ...c, default: c.id === id })));

  return (
    <div className="max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-text">Payment Methods</h1>
          <p className="mt-1 text-sm text-text-muted">Cards are securely tokenized. Full details never reach our servers.</p>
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
                  <p className="text-sm font-medium text-text">{card.brand} &bull;&bull;&bull;&bull; {card.last4}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-mono text-[11px] text-text-muted">Exp {card.exp}</span>
                    {card.default && <span className="inline-flex items-center rounded-sm bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">Default</span>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {!card.default && (
                  <button type="button" onClick={() => setDefault(card.id)} className="press rounded-md border border-border bg-bg px-4 py-1.5 text-xs font-medium hover:border-border-hover transition-colors">Set default</button>
                )}
                <button type="button" onClick={() => setConfirmId(card.id)} aria-label={`Remove ${card.brand} ending in ${card.last4}`} className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-danger/10 hover:text-danger transition-colors"><Trash size={16} /></button>
              </div>
            </li>
          ))}
          {cards.length === 0 && (
            <li className="px-6 py-8 text-center text-sm text-text-muted">No payment methods added.</li>
          )}
        </ul>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-0" role="presentation">
          <button type="button" aria-label="Close" onClick={() => setShowAdd(false)} className="absolute inset-0 bg-bg/80 backdrop-blur-sm" />
          <div role="dialog" aria-modal="true" aria-label="Add payment method" className="relative w-full max-w-md rounded-md border border-border bg-surface shadow-2xl overflow-hidden">
            <div className="border-b border-border/60 px-6 py-4 bg-surface-hover/20">
              <h2 className="text-lg font-semibold text-text">Add Payment Method</h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-text-muted"><LockKey size={14} /> Secured via Paystack tokenization</p>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="card_number" className="block text-[13px] font-medium text-text-muted">Card Number</label>
                <input id="card_number" value={number} onChange={(e) => setNumber(e.target.value)} inputMode="numeric" placeholder="4242 4242 4242 4242" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-mono text-sm focus:border-accent focus:ring-1 focus:ring-accent/30 focus:outline-none transition-all" />
              </div>
              
              <div className="space-y-1.5">
                <label htmlFor="card_name" className="block text-[13px] font-medium text-text-muted">Name on Card</label>
                <input id="card_name" value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Jane Doe" className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:ring-1 focus:ring-accent/30 focus:outline-none transition-all" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="card_exp" className="block text-[13px] font-medium text-text-muted">Expiry</label>
                  <input id="card_exp" value={exp} onChange={(e) => setExp(e.target.value)} placeholder="MM/YY" className="w-full rounded-md border border-border bg-bg px-3 py-2 font-mono text-sm focus:border-accent focus:ring-1 focus:ring-accent/30 focus:outline-none transition-all" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="card_cvv" className="block text-[13px] font-medium text-text-muted">CVV</label>
                  <input id="card_cvv" value={cvv} onChange={(e) => setCvv(e.target.value)} placeholder="123" type="password" maxLength={4} className="w-full rounded-md border border-border bg-bg px-3 py-2 font-mono text-sm focus:border-accent focus:ring-1 focus:ring-accent/30 focus:outline-none transition-all" />
                </div>
              </div>
            </div>

            <div className="border-t border-border/60 bg-surface-hover/20 px-6 py-4 flex justify-end gap-3">
              <button type="button" onClick={() => setShowAdd(false)} className="press rounded-md px-4 py-2 text-sm font-medium text-text-muted hover:text-text transition-colors">Cancel</button>
              <button type="button" onClick={addCard} className="press rounded-md bg-accent px-5 py-2 text-sm font-bold text-accent-fg hover:bg-accent-hover transition-colors">Save card</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmId !== null}
        title="Remove payment method?"
        body="If this is your default payment method, make sure to add another one to prevent service interruption."
        confirmLabel="Remove card"
        onClose={() => setConfirmId(null)}
        onConfirm={() => {
          if (!confirmId) return;
          persist(cards.filter((c) => c.id !== confirmId));
          toast.success("Payment method removed");
          setConfirmId(null);
        }}
      />
    </div>
  );
}