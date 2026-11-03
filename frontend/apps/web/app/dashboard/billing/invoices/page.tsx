"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { PriceTag, EmptyState, TableSkeleton, Skeleton } from "@nairacloud/ui";
import { CaretDown, Download, FileText, Receipt } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DashCard, PageHeader } from "@/components/dashboard";
import { ErrorState } from "@/components/error-state";
import { notifyError } from "@/lib/notify-error";

type InvoiceLine = {
  plan?: string;
  count?: number;
  code?: string;
  label?: string;
  quantity?: number;
  unit?: string;
  unitPriceNgn?: number;
  amountNgn?: number;
};

type Invoice = {
  id: string;
  number: string;
  amountNgn: number;
  status: string;
  dueDate: string;
  paidAt: string | null;
  createdAt: string;
  lineItems?: InvoiceLine[];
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

function lineLabel(item: InvoiceLine): string {
  return item.label || item.plan || "Line";
}

function lineQty(item: InvoiceLine): string {
  const qty = item.quantity ?? item.count ?? 1;
  const unit = item.unit ? ` ${item.unit}` : "";
  return `${qty}${unit}`;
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
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api().get("/v1/billing/invoices") as { items: Invoice[]; meta: { page: number; limit: number; total: number } };
      setInvoices(data.items ?? []);
    } catch (err) {
      console.error("Failed to load invoices", err);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePdf = async (inv: Invoice, mode: "view" | "download") => {
    setBusyId(inv.id);
    try {
      await openInvoicePdf(inv.id, mode);
    } catch (err) {
      notifyError(err, mode === "download" ? "We couldn’t download that invoice." : "We couldn’t open that invoice.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl space-y-8">
      <PageHeader
        eyebrow="Billing"
        title={loading ? "" : "Invoices"}
        description={loading ? "" : "A complete history of your account charges, generated monthly."}
      />

      {loading ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-9 w-32" />
          </div>
          <TableSkeleton rows={8} columns={5} />
        </>
      ) : error ? (
        <ErrorState
          title="Couldn’t load your invoices"
          error={error}
          onRetry={() => void load()}
        />
      ) : invoices.length === 0 ? (
        <EmptyState
          title="No invoices"
          body="Invoices appear after you pay for an instance or renew a subscription."
          icon={<Receipt size={32} />}
        />
      ) : (
        <DashCard padding={false} className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-faint text-xs font-medium text-text-muted">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Issued</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="w-24 px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {invoices.map((inv) => {
                const lines = Array.isArray(inv.lineItems) ? inv.lineItems : [];
                const open = expandedId === inv.id;
                return (
                  <Fragment key={inv.id}>
                    <tr className="group transition-colors hover:bg-surface-hover/50">
                      <td className="px-4 py-3.5 font-mono text-sm font-medium text-text">
                        <button
                          type="button"
                          className="inline-flex max-w-full items-center gap-1.5 truncate"
                          onClick={() => setExpandedId(open ? null : inv.id)}
                          aria-expanded={open}
                          title={inv.number}
                        >
                          <CaretDown
                            size={12}
                            className={`shrink-0 text-text-muted transition-transform ${open ? "rotate-0" : "-rotate-90"}`}
                          />
                          <span className="truncate">{inv.number}</span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-text-muted">
                        {new Date(inv.createdAt ?? inv.dueDate).toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-sm text-text">
                        <PriceTag amount={inv.amountNgn} />
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-medium ${STATUS_TONE[inv.status] ?? "bg-surface text-text-muted"}`}>
                          {statusLabel(inv.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => void handlePdf(inv, "view")}
                            aria-label={`View ${inv.number}`}
                            className="press inline-flex h-8 w-8 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-surface-hover hover:text-text disabled:opacity-50"
                          >
                            <FileText size={16} aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => void handlePdf(inv, "download")}
                            aria-label={`Download ${inv.number}`}
                            className="press inline-flex h-8 w-8 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-surface-hover hover:text-text disabled:opacity-50"
                          >
                            <Download size={16} aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {open ? (
                      <tr className="bg-surface/30">
                        <td colSpan={5} className="px-4 py-3">
                          {lines.length === 0 ? (
                            <p className="text-xs text-text-muted">No line items on this invoice (base plan charge only).</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {lines.map((line, idx) => (
                                <li
                                  key={`${inv.id}-line-${idx}`}
                                  className="flex min-w-0 items-center justify-between gap-3 text-xs"
                                >
                                  <span className="min-w-0 truncate text-text-muted" title={lineLabel(line)}>
                                    {lineLabel(line)}
                                    <span className="text-text-muted/80"> · {lineQty(line)}</span>
                                  </span>
                                  <span className="shrink-0 font-mono text-text">
                                    <PriceTag amount={Number(line.amountNgn ?? 0)} />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </DashCard>
      )}
    </div>
  );
}
