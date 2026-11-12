"use client"

import * as React from "react"
import Link from "next/link"
import { EmptyState } from "@/components/ui"
import { Page, PageHeader } from "@/components/app-shell/page"
import { useSupportTickets, useCreateTicket, useSupportChat, useSupportMacros } from "@/features/support/support"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { useDashboardAccess } from "@/features/settings/public-settings"
import { AccessNotice } from "@/components/shared/access-notice"

const createTicketSchema = z.object({
  category: z.enum(["billing", "technical", "network", "abuse", "account"]),
  subject: z.string().min(1, "Enter a subject"),
  body: z.string().min(1, "Describe your issue"),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
})

function SelectItem({ children, value }: { children: React.ReactNode; value: string }) {
  return <option value={value}>{children}</option>
}

export default function SupportPage() {
  const access = useDashboardAccess()
  const { data, isPending, error } = useSupportTickets()
  const createTicket = useCreateTicket()
  const supportChat = useSupportChat()
  const { data: macros } = useSupportMacros()
  const [open, setOpen] = React.useState(false)
  const [chatOpen, setChatOpen] = React.useState(false)
  const [chatMessage, setChatMessage] = React.useState("")
  const [chatReplies, setChatReplies] = React.useState<Array<{ role: string; text: string }>>([])

  const form = useForm<z.infer<typeof createTicketSchema>>({
    resolver: zodResolver(createTicketSchema),
    defaultValues: { category: "technical", subject: "", body: "", priority: "normal" },
  })

  if (isPending) {
    return (
      <Page width="wide">
        <PageHeader title="Support" description="Get help with your account and instances." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 h-64 flex items-center justify-center">
          <span className="text-text-muted">Loading tickets…</span>
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page width="wide">
        <PageHeader title="Support" description="Get help with your account and instances." />
        <div className="rounded-lg border border-border-subtle bg-card p-5 max-w-2xl">
          <p className="text-text-muted">Failed to load support tickets.</p>
        </div>
      </Page>
    )
  }

  const onSubmit = async (values: z.infer<typeof createTicketSchema>) => {
    try {
      await createTicket.mutateAsync(values)
      setOpen(false)
      form.reset()
      toast.success("Support ticket created")
    } catch {
      // error handled by sonner toast in mutation or fallback
    }
  }

  const handleChat = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chatMessage.trim()) return
    const newReplies = [...chatReplies, { role: "user", text: chatMessage }]
    setChatReplies(newReplies)
    const current = chatMessage
    setChatMessage("")
    try {
      const { reply } = await supportChat.mutateAsync({ message: current })
      setChatReplies([...newReplies, { role: "agent", text: reply }])
    } catch {
      setChatReplies([...newReplies, { role: "agent", text: "Sorry, something went wrong." }])
    }
  }

  return (
    <Page width="wide">
      {!access.actionEnabled("support.create") && <AccessNotice>Creating support tickets is unavailable because an administrator temporarily disabled it.</AccessNotice>}
      <PageHeader
        title="Support"
        description="Open a support ticket for billing, technical, network, abuse, or account issues."
        actions={access.actionEnabled("support.create") ? <Button onClick={() => setOpen(true)}>New ticket</Button> : undefined}
      />
      {(data?.items?.length ?? 0) === 0 ? (
        <EmptyState title="No support tickets" body="Open a ticket if you need help with your account or instances." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border-subtle">
          <table className="w-full table-fixed border-collapse text-left">
            <thead className="bg-surface/50">
              <tr className="border-b border-border-subtle text-xs text-text-muted">
                <th scope="col" className="w-[24%] px-4 py-3 font-medium">Subject</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Category</th>
                <th scope="col" className="w-[20%] px-4 py-3 font-medium">Status</th>
                <th scope="col" className="w-20 px-4 py-3 font-medium text-right">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {data.items.map((t) => (
                <tr key={t.id} className="transition-colors hover:bg-surface/40">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/support/${t.id}`} className="font-mono text-sm text-text hover:text-accent">
                      {t.subject}
                    </Link>
                    <p className="mt-0.5 text-xs text-text-muted">{t.body ?? "No description"}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-text-muted">{t.category}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        t.status === "open" ? "bg-warning/10 text-warning" : t.status === "resolved" || t.status === "closed"
                          ? "bg-success/10 text-success"
                          : "bg-muted/50 text-muted-foreground"
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-text-muted text-right">
                    {new Date(t.createdAt).toLocaleDateString("en-NG")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <h3 className="text-sm font-semibold text-text mb-4">Quick chat</h3>
          <div className="h-48 overflow-y-auto border border-border-subtle rounded-lg p-3 mb-3 bg-surface/30 space-y-2">
            {chatReplies.map((m, i) => (
              <div key={i} className={`max-w-[80%] rounded-lg p-2 text-sm ${
                m.role === "user" ? "ml-auto bg-accent text-accent-foreground" : "mr-auto bg-surface text-text"
              }`}>
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleChat} className="flex gap-2">
            <Input value={chatMessage} onChange={(e) => setChatMessage(e.target.value)} placeholder="Type a message…" className="flex-1" />
            <button type="submit" disabled={supportChat.isPending || !chatMessage.trim()} className="px-3 py-2 rounded-md bg-accent text-accent-foreground text-sm font-medium hover:bg-accent/90 disabled:opacity-50">
              Send
            </button>
          </form>
          {supportChat.isPending && <p className="mt-1 text-xs text-text-muted">Sending…</p>}
        </div>
        <div className="rounded-lg border border-border-subtle bg-card p-5">
          <h3 className="text-sm font-semibold text-text mb-4">Saved replies</h3>
              {macros?.length ?? 0 ? (
                <ul className="space-y-2">
                  {(macros ?? []).map((m) => (
                    <li key={m.id} className="flex items-center justify-between p-2 rounded-lg border border-border-subtle hover:bg-surface/40">
                      <div>
                        <p className="text-xs font-medium text-text">{m.name}</p>
                        <p className="text-[10px] text-text-muted truncate max-w-[200px]">{m.body}</p>
                      </div>
                      <span className="text-[10px] text-text-muted uppercase tracking-wider">{m.category}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-text-muted">No saved replies yet.</p>
              )}
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New support ticket</DialogTitle>
            <DialogDescription>Describe your issue and our team will get back to you.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-text">Category</label>
                <Select {...form.register("category")}>
                  <SelectItem value="billing">Billing</SelectItem>
                  <SelectItem value="technical">Technical</SelectItem>
                  <SelectItem value="network">Network</SelectItem>
                  <SelectItem value="abuse">Abuse</SelectItem>
                  <SelectItem value="account">Account</SelectItem>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-text">Priority</label>
                <Select {...form.register("priority")}>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-text">Subject</label>
              <Input {...form.register("subject")} placeholder="Brief description of your issue" />
              {form.formState.errors.subject && <span className="text-xs text-destructive">{form.formState.errors.subject.message}</span>}
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-text">Message</label>
              <Textarea {...form.register("body")} placeholder="Describe what's happening..." className="min-h-[120px]" />
              {form.formState.errors.body && <span className="text-xs text-destructive">{form.formState.errors.body.message}</span>}
            </div>
            <Button type="submit" disabled={createTicket.isPending} className="w-full">
              {createTicket.isPending ? "Creating…" : "Create ticket"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
