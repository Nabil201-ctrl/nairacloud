"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "@/lib/api";

type Message = { author: "you" | "support"; at: string; text: string };
type Ticket = { id: string; subject: string; category: string; status: string; lastUpdateAt: string; messages: Message[] };

function fmt(iso: string): string {
  return new Date(iso).toLocaleString("en-NG", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function TicketPage() {
  const params = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [reply, setReply] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const t = await api().get(`/v1/support/${params.id}`) as Ticket;
        setTicket(t ?? null);
      } catch (err) {
        console.error("Failed to load ticket", err);
      }
    };
    void load();
  }, [params.id]);

  if (!ticket) {
    return (
      <section>
        <h1 className="text-2xl font-bold tracking-tight">Ticket not found</h1>
        <p className="mt-2 text-sm text-text-muted">It may have been archived.</p>
        <Link href="/dashboard/support" className="press mt-4 inline-flex rounded-sm border border-border px-4 py-2 text-sm hover:border-border-hover">Back to tickets</Link>
      </section>
    );
  }

  const send = async () => {
    if (!reply.trim()) return;
    try {
      await api().post(`/v1/support/${ticket.id}/reply`, { message: reply.trim() });
      const updated = await api().get(`/v1/support/${ticket.id}`) as Ticket;
      setTicket(updated ?? null);
      setReply("");
      toast.success("Replied");
    } catch (err) {
      toast.error("Reply failed");
    }
  };

  return (
    <section className="mx-auto max-w-3xl">
      <Link href="/dashboard/support" className="press inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
        <ArrowLeft size={14} aria-hidden /> Tickets
      </Link>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">{ticket.subject}</h1>
          <p className="mt-1 text-xs text-text-muted">{ticket.category} · {ticket.id}</p>
        </div>
        <span className={`font-mono text-xs ${ticket.status === "open" ? "text-accent" : "text-text-muted"}`}>{ticket.status.toUpperCase()}</span>
      </div>

      <ul className="mt-6 space-y-4">
        {ticket.messages.map((m, i) => (
          <li key={i} className={`flex ${m.author === "you" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[80%] rounded-md border border-border px-4 py-3 ${m.author === "you" ? "bg-accent/10 border-accent/30" : "bg-surface"}`}>
              <p className="text-xs text-text-muted">{m.author === "you" ? "You" : "NairaCloud support"} · {fmt(m.at)}</p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm">{m.text}</p>
            </div>
          </li>
        ))}
      </ul>

      {ticket.status === "open" && (
        <div className="mt-6 rounded-md border border-border bg-surface p-4">
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} placeholder="Reply on the thread…" className="w-full resize-none rounded-sm border border-border bg-bg px-3 py-2 text-sm focus:border-accent focus:outline-none" />
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={send} disabled={!reply.trim()} className="press rounded-sm bg-accent px-5 py-2 text-sm font-semibold text-accent-fg hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40">Send reply</button>
          </div>
        </div>
      )}
      {ticket.status === "closed" && (
        <p className="mt-6 rounded-md border border-border bg-surface px-4 py-3 text-center text-xs text-text-muted">This ticket is closed. Open a new one if the issue is still biting.</p>
      )}
    </section>
  );
}