"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@nairacloud/ui";
import { Plus, ArrowSquareOut } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { DashCard, PageHeader, PrimaryButton, SecondaryButton, LinkButton } from "@/components/dashboard";
import { ErrorState } from "@/components/error-state";
import { EmptyState, TableSkeleton } from "@nairacloud/ui";

const FREESCOUT_URL =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_FREESCOUT_URL?.replace(/\/$/, "")) ||
  "https://support.nairacloud.xyz";

type Ticket = { id: string; subject: string; category: string; status: string; lastUpdateAt: string; messages: { author: "you" | "support"; at: string; text: string }[] };

const CATEGORIES = ["Billing", "Network", "Deployment", "Account", "Feature"];

function statusLabel(status: string): string {
  return status === "open" ? "Open" : status === "closed" ? "Closed" : status;
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const router = useRouter();
  const [showNew, setShowNew] = useState(false);
  const [category, setCategory] = useState("Billing");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api().get("/v1/support") as { items: Ticket[]; meta: { page: number; limit: number; total: number } };
      setTickets(data.items ?? []);
    } catch (err) {
      setError(errorMessage(err, "We couldn’t load your tickets. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Give the ticket a subject and a description");
      return;
    }
    try {
      const t = await api().post("/v1/support", { category, subject: subject.trim(), body: body.trim() }) as Ticket;
      setSubject("");
      setBody("");
      setShowNew(false);
      toast.success("Ticket created");
      router.push(`/dashboard/support/${t.id}`);
    } catch {
      toast.error("Could not create ticket. Your draft is still here.");
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Support"
        title={loading ? "" : "Support"}
        description={loading ? "" : "Real humans, Nigerian time. Most tickets get a reply the same day."}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton
              href={FREESCOUT_URL}
              target="_blank"
              rel="noopener noreferrer"
              variant="secondary"
            >
              <ArrowSquareOut size={14} weight="bold" />
              Agent desk
            </LinkButton>
            <PrimaryButton onClick={() => setShowNew(true)} disabled={loading}>
              <Plus size={14} weight="bold" /> New ticket
            </PrimaryButton>
          </div>
        }
      />

      {loading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : error ? (
        <ErrorState
          title="Couldn’t load your tickets"
          message={error}
          onRetry={() => void load()}
          className="max-w-2xl"
        />
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No tickets yet"
          body="Open a ticket when something breaks. We reply within the day."
          icon={<Plus size={32} />}
          action={<PrimaryButton onClick={() => setShowNew(true)}>New ticket</PrimaryButton>}
        />
      ) : (
        <DashCard padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-faint text-xs font-medium text-text-muted">
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Messages</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {tickets.map((t) => (
                <tr key={t.id} className="transition-colors hover:bg-surface-hover/50">
                  <td className="relative max-w-[22rem] px-4 py-3.5 font-medium text-text">
                    <Link href={`/dashboard/support/${t.id}`} className="block truncate after:absolute after:inset-0">
                      {t.subject}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-text-muted">{t.category}</td>
                  <td className="px-4 py-3.5 text-text-muted">{t.messages.length}</td>
                  <td className="px-4 py-3.5 text-text-muted">
                    {new Date(t.lastUpdateAt).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}
                  </td>
                  <td className={`px-4 py-3.5 text-right text-xs ${t.status === "open" ? "text-accent" : "text-text-muted"}`}>
                    {statusLabel(t.status)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DashCard>
      )}

      <AlertDialog
        open={showNew}
        onOpenChange={(next) => {
          if (!next) setShowNew(false);
        }}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>New ticket</AlertDialogTitle>
            <AlertDialogDescription>Open a support request. We reply within the day.</AlertDialogDescription>
          </AlertDialogHeader>
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-text">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm text-text focus:border-border-hover focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-text">Subject</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="What's going on?"
              autoFocus
              className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm text-text focus:border-border-hover focus:outline-none"
            />
          </label>
          <label className="mt-4 block">
            <span className="mb-1 block text-sm font-medium text-text">Description</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              placeholder="Include the hostname and what you tried."
              className="w-full resize-none rounded-sm border border-border bg-bg px-3 py-2 text-sm text-text focus:border-border-hover focus:outline-none"
            />
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowNew(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void openNew()}>Open ticket</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
