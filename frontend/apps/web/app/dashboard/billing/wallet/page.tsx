"use client";

import { useState } from "react";
import { CreditCard, Wallet, Plus, Receipt, CaretRight, CheckCircle } from "@phosphor-icons/react";
import { PriceTag } from "@nairacloud/ui";

export default function WalletPage() {
  const [balance] = useState(12500); // ₦12,500
  const [amount, setAmount] = useState<number | "">("");

  const suggestedAmounts = [5000, 10000, 25000, 50000];

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-xl font-medium tracking-tight text-text">Wallet</h1>
        <p className="mt-1 text-sm text-text-muted">Manage your NairaCloud balance and add funds.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Current Balance Card */}
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/10 text-accent">
              <Wallet size={20} weight="fill" />
            </div>
            <div>
              <p className="text-sm font-medium text-text">Available Balance</p>
              <p className="text-xs text-text-muted">Prepaid funds ready to use</p>
            </div>
          </div>
          <div className="text-4xl font-bold tracking-tight text-text">
            <PriceTag amount={balance} />
          </div>
          <p className="mt-2 text-sm text-text-muted">
            Your instances will pause automatically if this balance reaches ₦0.00.
          </p>
        </div>

        {/* Add Funds Card */}
        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-text mb-4">Add Funds via Paystack</h2>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); alert("Opening Paystack checkout..."); }}>
            
            <div className="grid grid-cols-4 gap-2">
              {suggestedAmounts.map(amt => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmount(amt)}
                  className={`rounded-md border py-2 text-xs font-medium transition-colors ${amount === amt ? "border-accent bg-accent/10 text-accent" : "border-border bg-surface-hover/30 text-text hover:border-text-muted"}`}
                >
                  ₦{(amt / 1000).toFixed(0)}k
                </button>
              ))}
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-text-muted">₦</span>
              <input 
                type="number"
                min="1000"
                step="500"
                placeholder="Other amount (min ₦1,000)"
                className="w-full rounded-md border border-border bg-bg pl-8 pr-3 py-2.5 text-sm text-text placeholder:text-text-muted focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent/30"
                value={amount}
                onChange={(e) => setAmount(e.target.value ? Number(e.target.value) : "")}
              />
            </div>

            <button
              type="submit"
              disabled={!amount || amount < 1000}
              className="press flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              <Plus size={16} weight="bold" />
              <span>Proceed to Checkout</span>
            </button>
            <p className="text-center text-[10px] text-text-muted flex items-center justify-center gap-1">
              <CheckCircle size={12} /> Secure one-time payment. No auto-charges.
            </p>
          </form>
        </div>
      </div>

      <hr className="border-border/60" />

      {/* Transaction History (Mock) */}
      <div>
        <h2 className="text-sm font-semibold text-text mb-4">Recent Top-ups</h2>
        <div className="rounded-md border border-border bg-surface/30 overflow-hidden">
          <ul className="divide-y divide-border">
            {[
              { id: "tx_1", date: "Sep 12, 2026", amount: 10000, status: "Successful", ref: "T389482939" },
              { id: "tx_2", date: "Aug 10, 2026", amount: 15000, status: "Successful", ref: "T847291038" },
              { id: "tx_3", date: "Jul 05, 2026", amount: 5000, status: "Successful", ref: "T193847291" },
            ].map(tx => (
              <li key={tx.id} className="flex items-center justify-between p-4 hover:bg-surface-hover/30 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-accent">
                    <Receipt size={16} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-text">Paystack Top-up</p>
                    <p className="text-[11px] text-text-muted">Ref: {tx.ref} &middot; {tx.date}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-accent">+<PriceTag amount={tx.amount} /></p>
                  <p className="text-[11px] text-text-muted">{tx.status}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
