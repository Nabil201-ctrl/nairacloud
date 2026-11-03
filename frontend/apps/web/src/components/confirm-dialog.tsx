"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type ConfirmDialogProps = {
  open: boolean
  title: string
  body?: React.ReactNode
  confirmLabel?: string
  cancelLabel?: string
  onClose: () => void
  onConfirm: () => void
  destructive?: boolean
  requireText?: string
  className?: string
}

export function ConfirmDialog({ open, title, body, confirmLabel = "Confirm", cancelLabel = "Cancel", onClose, onConfirm, destructive = false, requireText, className }: ConfirmDialogProps) {
  const [typed, setTyped] = React.useState("")

  React.useEffect(() => {
    if (!open) setTyped("")
  }, [open])

  const blocked = Boolean(requireText && typed.trim() !== requireText)

  return (
    <Dialog open={open} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={cn("sm:max-w-md", className)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {body && (typeof body === "string" ? <DialogDescription>{body}</DialogDescription> : <div className="text-sm text-muted-foreground">{body}</div>)}
        </DialogHeader>
        {requireText && (
          <label className="grid gap-2 text-sm text-muted-foreground">
            <span>Type <span className="font-mono text-foreground">{requireText}</span> to confirm.</span>
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} className="font-mono" />
          </label>
        )}
        <DialogFooter>
          <Button onClick={onClose} variant="outline" className="w-40">
            {cancelLabel}
          </Button>
          <Button onClick={onConfirm} variant={destructive ? "danger" : "default"} className="w-40" disabled={blocked}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
