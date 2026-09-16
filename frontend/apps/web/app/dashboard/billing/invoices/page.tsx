"use client";

import { useEffect, useState } from "react";
import { PriceTag, EmptyState } from "@nairacloud/ui";
import { Download, FileText, Receipt } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";

type Invoice = {
  id: string;
  number: string;
  amountNgn: number;
  status: string;
  dueDate: string;
  paidAt: string | null;
  createdAt: string;
};

type InvoicePdf =
  | { url: string }
  | { html: string; number?: string; amountNgn?: number; status?: string; dueDate?: string; paidAt?: string | null };

const STATUS_TONE: Record<string, string> = {
  PAID: "bg-success/10 text-success",
  DUE: "bg-warning/10 text-warning",
  FAILED: "bg-danger/10 text-danger",
  VOID: "bg-surface text-text-muted",
};

function statusLabel(status: string): string {
  switch (status) {
    case "PAID":
      return "Paid";
    case "DUE":
      return "Due";
    case "FAILED":
      return "Failed";
    case "VOID":
      return "Void";
    default:
      return status;
  }
}

async function openInvoicePdf(id: string, mode: "view" | "download") {
  const data = await api().get(`/v1/billing/invoices/${id}/pdf`) as InvoicePdf;
  if ("url" in data && data.url) {
    if (mode === "download") {
      const a = document.createElement("a");
      a.href = data.url;
      a.download = "";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      window.open(data.url, "_blank", "noopener,noreferrer");
    }
    return;
  }
  if ("html" in data && data.html) {
    const blob = new Blob([data.html], { type: "text/html" });
    const objectUrl = URL.createObjectURL(blob);
    if (mode === "download") {
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = `${data.number ?? id}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } else {
      window.open(objectUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    }
    return;
  }
  throw new Error("No invoice document returned");
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/billing/invoices") as { items: Invoice[]; meta: { page: number; limit: number; total: number } };
        setInvoices(data.items ?? []);
      } catch (err) {
        console.error("Failed to load invoices", err);
        toast.error("Could not load invoices");
      }
    };
    void load();
  }, []);

  const handlePdf = async (inv: Invoice, mode: "view" | "download") => {
    setBusyId(inv.id);
    try {
      await openInvoicePdf(inv.id, mode);
    } catch {
      toast.error(mode === "download" ? "Download failed" : "Could not open invoice");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl">
      <div className="mb-8">
        <h1 className="text-xl font-medium tracking-tight text-text">Invoices</h1>
        <p className="mt-1 text-sm text-text-muted">A complete history of your account charges, generated monthly.</p>
      </div>

      {invoices.length === 0 ? (
        <EmptyState
          title="No invoices"
          body="Invoices appear after you pay for an instance or renew a subscription."
          icon={<Receipt size={32} />}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-border/60 bg-surface/30">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 bg-surface-hover/20 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <th className="px-5 py-3">Invoice Number</th>
                <th className="px-5 py-3">Issue Date</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Status</th>
                <th className="w-24 px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {invoices.map((inv) => (
                <tr key={inv.id} className="transition-colors hover:bg-surface-hover/40 group">
                  <td className="px-5 py-3.5 font-mono text-sm font-medium text-text">{inv.number}</td>
                  <td className="px-5 py-3.5 text-text-muted">{new Date(inv.createdAt ?? inv.dueDate).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td className="px-5 py-3.5 font-mono text-sm text-text"><PriceTag amount={inv.amountNgn} /></td>
                  <td className="px-5 py-3.5">
                    <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${STATUS_TONE[inv.status] ?? "bg-surface text-text-muted"}`}>{statusLabel(inv.status)}</span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button type="button" disabled={busyId === inv.id} onClick={() => void handlePdf(inv, "view")} aria-label={`View ${inv.number}`} className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text transition-colors disabled:opacity-50"><FileText size={16} aria-hidden /></button>
                      <button type="button" disabled={busyId === inv.id} onClick={() => void handlePdf(inv, "download")} aria-label={`Download ${inv.number}`} className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text transition-colors disabled:opacity-50"><Download size={16} aria-hidden /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
