"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift, Copy, CheckCircle, Users, ChartLineUp } from "@phosphor-icons/react";
import { toast } from "sonner";
import { EmptyState, PriceTag, Skeleton, TableSkeleton } from "@nairacloud/ui";
import { ApiError } from "@nairacloud/api-client";
import { api } from "@/lib/api";
import { WEB_URL } from "@/lib/site";
import { DashCard, PageHeader, PrimaryButton, SecondaryButton } from "@/components/dashboard";

type ReferralHistoryItem = {
  id: string;
  user: string;
  status: string;
  amount: number;
  date: string;
  paidAt: string | null;
};

type ReferralData = {
  referralCode: string;
  /** Reward per converted referral, in Naira — sent so copy can't drift. */
  bonusNgn: number;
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
    // Land refs on our own signup page: it reads ?ref= into the signup request,
    // so the referral is actually recorded (the waitlist site drops the code).
    return `${WEB_URL}/signup?ref=${encodeURIComponent(data.referralCode)}`;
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
      <div className="max-w-4xl space-y-6">
        <PageHeader title="Referrals" description="Invite friends and earn cloud credits." />
        <div className="grid grid-cols-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-3 p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-20" />
            </div>
          ))}
        </div>
        <TableSkeleton rows={5} columns={4} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-4xl space-y-6">
        <PageHeader title="Referrals" description="Invite friends and earn cloud credits." />
        <DashCard className="border-danger/40">
          <p className="text-sm text-danger">{error ?? "No referral data."}</p>
          <SecondaryButton onClick={() => void load()} className="mt-4">
            Retry
          </SecondaryButton>
        </DashCard>
      </div>
    );
  }

  const { stats, history, bonusNgn } = data;

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader
        eyebrow="Account"
        title="Referrals"
        description={`Earn ₦${bonusNgn.toLocaleString("en-NG")} in cloud credits for each friend you refer — credited once they deploy their first paid instance.`}
      />

      <DashCard>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-muted">
              <Gift size={18} />
            </div>
            <div>
              <p className="text-sm font-medium text-text">Your referral link</p>
              <p className="mt-0.5 text-xs text-text-muted">Share this link — payouts credit your account automatically.</p>
            </div>
          </div>
          <PrimaryButton onClick={copyLink} className="shrink-0">
            {copied ? <CheckCircle size={14} weight="bold" className="text-accent" /> : <Copy size={14} weight="bold" />}
            {copied ? "Copied" : "Copy link"}
          </PrimaryButton>
        </div>
        <div className="mt-4 overflow-hidden rounded-sm border border-border-faint bg-bg px-3 py-2.5">
          <span className="block truncate font-mono text-sm text-text-secondary">{referralLink}</span>
        </div>
      </DashCard>

      <section
        aria-label="Referral summary"
        className="grid grid-cols-1 divide-y divide-border-subtle overflow-hidden rounded-lg border border-border-subtle bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
            <Users size={14} aria-hidden />
            Total signups
          </div>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">{stats.totalSignups}</p>
          <p className="mt-2 text-xs text-text-muted">People who joined with your link.</p>
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
            <ChartLineUp size={14} aria-hidden />
            Conversion
          </div>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">{stats.conversionRate}%</p>
          <p className="mt-2 text-xs text-text-muted">Signups that deployed a paid instance.</p>
        </div>
        <div className="p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted">
            <Gift size={14} aria-hidden className="text-accent" />
            Earned
          </div>
          <p className="mt-2 font-mono text-[22px] font-medium leading-none text-text tabular-nums">
            <PriceTag amount={stats.totalEarned} />
          </p>
          <p className="mt-2 text-xs text-text-muted">Credits added to your account.</p>
        </div>
      </section>

      <div>
        <div className="mb-3 flex items-end justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-text">Referral history</h2>
            <p className="mt-0.5 text-xs text-text-muted">Every signup and reward.</p>
          </div>
        </div>
        {history.length === 0 ? (
          <EmptyState
            title="No referrals yet"
            body="Share your link. Signups and payouts will show up here."
            icon={<Gift size={32} />}
          />
        ) : (
          <DashCard padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-faint text-xs font-medium text-text-muted">
                  <th className="px-4 py-3">Person</th>
                  <th className="px-4 py-3">Signed up</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Reward</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-faint">
                {history.map((ref) => {
                  const paid = ref.status === "Paid Out";
                  return (
                    <tr key={ref.id} className="transition-colors hover:bg-surface-hover/50">
                      <td className="max-w-[16rem] truncate px-4 py-3.5 font-medium text-text" title={ref.user}>{ref.user}</td>
                      <td className="px-4 py-3.5 text-text-muted">{formatSignedUp(ref.date)}</td>
                      <td className="px-4 py-3.5">
                        <span className={paid ? "text-success" : "text-text-muted"}>
                          {paid ? (ref.paidAt ? `Paid ${formatSignedUp(ref.paidAt)}` : "Paid") : ref.status}
                        </span>
                      </td>
                      <td className={`px-4 py-3.5 text-right font-mono ${paid ? "text-accent" : "text-text-muted"}`}>
                        {paid ? "+" : ""}
                        <PriceTag amount={ref.amount} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </DashCard>
        )}
      </div>
    </div>
  );
}
