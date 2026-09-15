"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, ArrowUpRight } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";

type Ticket = { id: string; subject: string; category: string; status: string; lastUpdateAt: string; messages: { author: "you" | "support"; at: string; text: string }[] };

const CATEGORIES = ["Billing", "Network", "Deployment", "Account", "Feature"];

const STATUS_TONE: Record<string, string> = { open: "text-accent", closed: "text-text-muted" };

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const router = useRouter();
  const [showNew, setShowNew] = useState(false);
  const [category, setCategory] = useState("Billing");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const data = await api().get("/v1/support") as { items: Ticket[]; meta: { page: number; limit: number; total: number } };
        setTickets(data.items ?? []);
      } catch (err) {
        console.error("Failed to load tickets", err);
      }
    };
    void load();
  }, []);

  const openNew = async () => {
    if (!subject.trim() || !body.trim()) {
      toast.error("Give the ticket a subject and a description");
      return;
    }
    try {
      const t = await api().post("/v1/support", { category, subject: subject.trim(), body: body.trim() }) as Ticket;
      setSubject(""); setBody("");
      setShowNew(false);
      router.push(`/dashboard/support/${t.id}`);
    } catch (err) {
      toast.error("Failed to create ticket");
    }
  };

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Support</h1>
          <p className="mt-1 text-sm text-text-muted">Open on WhatsApp, closed within the day. Anchored Nigerian time.</p>
        </div>
        <button type="button" onClick={() => setShowNew(true)} className="press flex items-center gap-2 rounded-sm bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover">
          <Plus size={16} aria-hidden /> New ticket
        </button>
      </div>

      <ul className="mt-6 divide-y divide-border overflow-hidden rounded-md border border-border bg-surface">
        {tickets.map((t) => (
          <li key={t.id}>
            <Link href={`/dashboard/support/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-surface-hover">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {t.subject}
                  <ArrowUpRight size={14} aria-hidden className="shrink-0 text-text-muted" />
                </p>
                <p className="mt-0.5 text-xs text-text-muted">{t.category} · {t.messages.length} message{t.messages.length === 1 ? "" : "s"} · updated {new Date(t.lastUpdateAt).toLocaleDateString("en-NG", { month: "short", day: "numeric" })}</p>
              </div>
              <span className={`font-mono text-xs ${STATUS_TONE[t.status]}`}>{t.status.toUpperCase()}</span>
            </Link>
          </li>
        ))}
      </ul>

      {showNew && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <button type="button" aria-label="Close" onClick={() => setShowNew(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div role="dialog" aria-modal="true" aria-label="New support ticket" className="relative w-full max-w-md rounded-md border border-border bg-surface p-6" style={{ boxShadow: "0 32px 80px rgba(0,0,0,0.6)" }}>
            <h2 className="text-lg font-bold">New ticket</h2>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">Subject</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What's going on?" autoFocus className="w-full rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
            </label>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-medium">Description</span>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="Include the hostname and what you tried." className="w-full resize-none rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setShowNew(false)} className="press rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Cancel</button>
              <button type="button" onClick={openNew} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover">Open ticket</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}