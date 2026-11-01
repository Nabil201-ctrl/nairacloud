import * as React from "react"
import { notFound } from "next/navigation"

import { Page, PageHeader } from "@/components/app-shell/page"
import { useSupportTicket, useReplyTicket, useAddMessage } from "@/features/support/support"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"

export default function SupportTicketPage({ params }: { params: { id: string } }) {
  const { id } = params
  const { data: ticket, isPending, error, refetch } = useSupportTicket(id)
  const replyTicket = useReplyTicket()
  const [body, setBody] = React.useState("")

  if (error && !ticket) return notFound()
  if (!ticket || isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Support ticket" description="Loading…" />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading ticket…</span>
        </div>
      </Page>
    )
  }

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    try {
      await replyTicket.mutateAsync({ id: ticket.id, message: body })
      setBody("")
      void refetch()
      toast.success("Reply sent")
    } catch {
      // error toast handled elsewhere
    }
  }

  const messages = ticket.messages ?? []

  return (
    <Page width="wide">
      <PageHeader
        title={`Ticket #${ticket.id}`}
        description={ticket.subject}
      />
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
        <div className="col-span-full rounded-lg border border-border-subtle bg-card p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-xs text-text-muted">Ticket #{ticket.id}</span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                ticket.status === "open" ? "bg-warning/10 text-warning" : ticket.status === "resolved" || ticket.status === "closed"
                  ? "bg-success/10 text-success"
                  : "bg-muted/50 text-muted-foreground"
              }`}
            >
              {ticket.status}
            </span>
          </div>
          <p className="text-sm text-text">{ticket.body}</p>
          <div className="mt-3 flex items-center gap-2 text-xs text-text-muted">
            <span>Category: {ticket.category}</span>
            <span>Created: {new Date(ticket.createdAt).toLocaleDateString("en-NG")}</span>
          </div>
        </div>
        <div className="col-span-full rounded-lg border border-border-subtle bg-card p-4 h-[400px] overflow-y-auto">
          <h3 className="text-xs font-semibold text-text-muted mb-3 uppercase tracking-wider">Conversation</h3>
          <div className="space-y-3">
            {messages.map((m) => (
              <div key={m.id} className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-text-muted">{m.authorId === "me" ? "You" : "Support"}</span>
                <p className="text-sm text-text break-words">{m.body}</p>
                <span className="text-[10px] text-text-muted">{new Date(m.createdAt).toLocaleString("en-NG")}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="col-span-full rounded-lg border border-border-subtle bg-card p-4">
          <form onSubmit={handleReply} className="flex flex-col gap-2">
            <div className="relative">
              <Input
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write a reply…"
                className="pr-12"
              />
              <Button type="submit" disabled={replyTicket.isPending || !body.trim()} className="absolute right-1 top-1 px-3">
                {replyTicket.isPending ? "Sending…" : "Send"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </Page>
  )
}
