"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift, Copy, CheckCircle, Users, ChartLineUp, CurrencyNgn } from "@phosphor-icons/react";
import { toast } from "sonner";
import { EmptyState, PriceTag } from "@nairacloud/ui";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";

type ReferralHistoryItem = {
  id: string;
  user: string;
  status: string;
  amount: number;
  date: string;
};

type ReferralData = {
  referralCode: string;
  stats: {
    totalSignups: number;
    conversionRate: number;
    totalEarned: number;
  };
  history: ReferralHistoryItem[];
};

function errMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function formatSignedUp(date: string): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" });
}

export default function ReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api().get<ReferralData>("/v1/referrals");
      setData(res);
    } catch (err) {
      setData(null);
      setError(errMessage(err, "Failed to load referrals"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const referralLink = useMemo(() => {
    if (!data?.referralCode) return "";
    const base =
      (typeof process !== "undefined" && process.env.NEXT_PUBLIC_WEB_URL?.replace(/\/$/, "")) ||
      (typeof window !== "undefined" ? window.location.origin : "");
    return `${base}/signup?ref=${encodeURIComponent(data.referralCode)}`;
  }, [data?.referralCode]);

  const copyLink = () => {
    if (!referralLink) return;
    void navigator.clipboard.writeText(referralLink);
    setCopied(true);
    toast.success("Referral link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="max-w-4xl">
        <p className="text-sm text-text-muted">Loading referrals…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-4xl rounded-md border border-danger/40 bg-surface p-6">
        <p className="text-sm text-danger">{error ?? "No referral data."}</p>
        <button type="button" onClick={() => void load()} className="press mt-4 rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">
          Retry
        </button>
      </div>
    );
  }

  const { stats, history } = data;

  return (
    <div className="max-w-4xl space-y-8">
      
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-accent/20 bg-accent/5 p-8 sm:p-12 text-center shadow-sm">
        <div className="absolute inset-0 bg-[url('/noise.png')] opacity-[0.03] mix-blend-overlay"></div>
        <div className="relative z-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent/20 text-accent mb-6 shadow-[0_0_40px_rgba(0,217,160,0.3)]">
            <Gift size={32} weight="fill" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-text">Invite friends. <span className="text-accent">Earn Free Hosting.</span></h1>
          <p className="mt-4 text-text-muted max-w-lg mx-auto leading-relaxed">
            Give your friends ₦1,000 in cloud credits when they sign up. Once they spend their first ₦2,000, we'll credit your wallet with <strong className="text-text">₦1,500</strong>.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <div className="flex h-12 w-full max-w-sm items-center justify-between rounded-full border border-border/60 bg-surface/80 px-4 py-2 backdrop-blur-sm">
              <span className="font-mono text-sm text-text truncate">{referralLink}</span>
            </div>
            <button
              onClick={copyLink}
              className="press flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-text px-6 font-bold text-bg hover:bg-text/90 transition-colors"
            >
              {copied ? <CheckCircle size={18} weight="bold" className="text-accent" /> : <Copy size={18} weight="bold" />}
              {copied ? "Copied!" : "Copy Link"}
            </button>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface/30 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-surface-hover text-text-muted">
              <Users size={16} />
            </div>
            <p className="text-sm font-medium text-text-muted">Total Signups</p>
          </div>
          <p className="text-3xl font-bold font-mono text-text">{stats.totalSignups}</p>
        </div>
        
        <div className="rounded-xl border border-border bg-surface/30 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-surface-hover text-text-muted">
              <ChartLineUp size={16} />
            </div>
            <p className="text-sm font-medium text-text-muted">Conversion Rate</p>
          </div>
          <p className="text-3xl font-bold font-mono text-text">{stats.conversionRate}%</p>
        </div>

        <div className="rounded-xl border border-accent/20 bg-accent/5 p-6 shadow-sm relative overflow-hidden">
          <div className="absolute right-0 top-0 -mr-4 -mt-4 opacity-10">
            <CurrencyNgn size={120} weight="fill" className="text-accent" />
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent/20 text-accent">
                <Gift size={16} weight="fill" />
              </div>
              <p className="text-sm font-medium text-accent">Total Earned</p>
            </div>
            <p className="text-3xl font-bold text-text"><PriceTag amount={stats.totalEarned} /></p>
          </div>
        </div>
      </div>

      <hr className="border-border/60" />

      {/* History */}
      <div>
        <h2 className="text-sm font-semibold text-text mb-4">Referral History</h2>
        {history.length === 0 ? (
          <EmptyState
            title="No referrals yet"
            body="Share your link. Signups and payouts will show up here."
            icon={<Gift size={32} />}
          />
        ) : (
          <div className="rounded-xl border border-border bg-surface/30 overflow-hidden shadow-sm">
            <ul className="divide-y divide-border/60 text-sm">
              {history.map((ref) => (
                <li key={ref.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 hover:bg-surface-hover/30 transition-colors gap-2">
                  <div>
                    <p className="font-medium text-text">{ref.user}</p>
                    <p className="text-[11px] text-text-muted">Signed up on {formatSignedUp(ref.date)}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className={`font-mono font-medium ${ref.amount > 0 ? "text-accent" : "text-text-muted"}`}>
                      {ref.amount > 0 ? <>+<PriceTag amount={ref.amount} /></> : "—"}
                    </p>
                    <p className="text-[11px] text-text-muted">{ref.status}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
