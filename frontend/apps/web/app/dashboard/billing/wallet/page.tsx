"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Wallet, Plus, Receipt, CheckCircle } from "@phosphor-icons/react";
import { PriceTag } from "@nairacloud/ui";
import { api } from "@/lib/api";

type WalletTransaction = {
  id: string;
  amount: number;
  type: string;
  status: string;
  reference: string;
  description: string | null;
  date: string;
};

type FundResponse = {
  checkoutUrl?: string;
  authorization_url?: string;
  reference?: string;
};

export default function WalletPage() {
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [amount, setAmount] = useState<number | "">("");
  const [funding, setFunding] = useState(false);

  const load = async () => {
    try {
      const wallet = await api().get("/v1/billing/wallet") as {
        balance: number;
        transactions?: WalletTransaction[];
        recentTransactions?: WalletTransaction[];
      };
      setBalance(wallet.balance ?? 0);
      setTransactions(wallet.transactions ?? wallet.recentTransactions ?? []);
    } catch (err) {
      console.error("Failed to load wallet", err);
      toast.error("Could not load wallet");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const suggestedAmounts = [5000, 10000, 25000, 50000];

  const fund = async () => {
    if (!amount || amount < 1000) return;
    setFunding(true);
    try {
      const res = await api().post("/v1/billing/wallet/fund", { amount }) as FundResponse;
      const url = res.checkoutUrl ?? res.authorization_url;
      if (url) {
        window.location.href = url;
        return;
      }
      toast.error("Checkout URL missing");
    } catch {
      toast.error("Funding failed");
    } finally {
      setFunding(false);
    }
  };

  const topups = transactions.filter(
    (t) =>
      t.type === "CREDIT" ||
      (t.description ?? "").toLowerCase().includes("fund") ||
      (t.description ?? "").toLowerCase().includes("top"),
  );

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-xl font-medium tracking-tight text-text">Wallet</h1>
        <p className="mt-1 text-sm text-text-muted">Manage your NairaCloud balance and add funds.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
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

        <div className="rounded-xl border border-border bg-surface p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-text mb-4">Add Funds via Paystack</h2>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void fund(); }}>
            <div className="grid grid-cols-4 gap-2">
              {suggestedAmounts.map((amt) => (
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
              disabled={!amount || amount < 1000 || funding}
              className="press flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              <Plus size={16} weight="bold" />
              <span>{funding ? "Redirecting…" : "Proceed to Checkout"}</span>
            </button>
            <p className="text-center text-[10px] text-text-muted flex items-center justify-center gap-1">
              <CheckCircle size={12} /> Secure one-time payment. No auto-charges.
            </p>
          </form>
        </div>
      </div>

      <hr className="border-border/60" />

      <div>
        <h2 className="text-sm font-semibold text-text mb-4">Recent Top-ups</h2>
        <div className="rounded-md border border-border bg-surface/30 overflow-hidden">
          <ul className="divide-y divide-border">
            {topups.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between p-4 hover:bg-surface-hover/30 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/10 text-accent">
                    <Receipt size={16} />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-text">{tx.description ?? "Paystack Top-up"}</p>
                    <p className="text-[11px] text-text-muted">Ref: {tx.reference} · {new Date(tx.date).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-accent">+<PriceTag amount={tx.amount} /></p>
                  <p className="text-[11px] text-text-muted">{tx.status}</p>
                </div>
              </li>
            ))}
            {topups.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-text-muted">No transactions yet.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
