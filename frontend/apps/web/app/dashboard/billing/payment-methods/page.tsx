"use client";

import { useEffect, useState } from "react";
import { Plus, Trash, CreditCard, Info } from "@phosphor-icons/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  ListSkeleton,
  Skeleton,
  CardSkeleton,
} from "@nairacloud/ui";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DashCard, PageHeader, PrimaryButton } from "@/components/dashboard";
import { ErrorState } from "@/components/error-state";
import { notifyError } from "@/lib/notify-error";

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
  const [error, setError] = useState<unknown>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api().get("/v1/billing/payment-methods") as PaymentMethod[];
      setCards(data ?? []);
    } catch (err) {
      console.error("Failed to load payment methods", err);
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const removeCard = async (id: string) => {
    // Optimistic: remove immediately; roll back on failure.
    const removed = cards.find((c) => c.id === id);
    setCards((prev) => prev.filter((c) => c.id !== id));
    toast.success("Payment method removed");
    try {
      await api().del(`/v1/billing/payment-methods/${id}`);
    } catch (err) {
      if (removed) setCards((prev) => [removed, ...prev]);
      notifyError(err, "We couldn’t remove that payment method.");
    }
    setConfirmId(null);
  };

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader
        eyebrow="Billing"
        title={loading ? "" : "Payment methods"}
        description={loading ? "" : "Cards saved by Paystack when you complete checkout. Full details never reach our servers."}
        actions={
          <PrimaryButton onClick={() => setShowAdd(true)} disabled={loading}>
            <Plus size={14} weight="bold" /> Add payment method
          </PrimaryButton>
        }
      />

      {loading ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-9 w-32" />
          </div>
          <ListSkeleton items={6} />
        </>
      ) : error ? (
        <ErrorState
          title="Couldn’t load your payment methods"
          error={error}
          onRetry={() => void load()}
        />
      ) : (
        <DashCard padding={false} className="overflow-hidden">
          <ul className="divide-y divide-border-faint">
            {cards.map((card) => (
            <li key={card.id} className="flex flex-col justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-surface-hover/50 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-14 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-muted">
                  <CreditCard size={20} weight="regular" />
                </div>
                <div>
                  <p className="text-sm font-medium text-text">
                    {brandLabel(card.cardType)} &bull;&bull;&bull;&bull; {card.last4}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-text-muted">Exp {formatExp(card.expMonth, card.expYear)}</span>
                    {card.bank && <span className="text-xs text-text-muted">{card.bank}</span>}
                    {card.isDefault && (
                      <span className="inline-flex items-center rounded-sm bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                        Default
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmId(card.id)}
                  aria-label={`Remove ${brandLabel(card.cardType)} ending in ${card.last4}`}
                  className="press inline-flex h-8 w-8 items-center justify-center rounded-sm text-text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                >
                  <Trash size={16} />
                </button>
              </div>
            </li>
          ))}
          {cards.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-text-muted">
              No payment methods yet. Complete a Paystack checkout to save a card.
            </li>
          )}
        </ul>
      </DashCard>
      )}

      <AlertDialog
        open={showAdd}
        onOpenChange={(next) => {
          if (!next) setShowAdd(false);
        }}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Add payment method</AlertDialogTitle>
            <AlertDialogDescription>
              Cards are tokenized by Paystack during checkout.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-4 p-5">
            <div className="flex items-start gap-3 rounded-md border border-border-faint bg-surface p-4">
              <Info size={18} className="mt-0.5 shrink-0 text-accent" />
              <p className="text-sm leading-relaxed text-text-muted">
                We cannot capture card numbers in the dashboard. Pay via Paystack checkout — Paystack stores a reusable authorization on success, and the card appears here automatically.
              </p>
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowAdd(false)}>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
