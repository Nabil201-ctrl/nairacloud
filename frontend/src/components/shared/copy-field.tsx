"use client"

import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { Icon } from "@/components/shared/icon"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"

/** Read-only value with a one-click copy button. For IPs, SSH commands, keys and connection strings. */
export function CopyField({
  value,
  label,
  mono = true,
  className,
}: {
  value: string
  label?: string
  mono?: boolean
  className?: string
}) {
  const copy = () => {
    if (!value) return
    void navigator.clipboard.writeText(value).then(() => toast.success("Copied"))
  }

  return (
    <InputGroup className={className}>
      <InputGroupInput
        value={value}
        readOnly
        aria-label={label}
        spellCheck={false}
        className={cn("text-[0.8125rem]", mono && "font-mono")}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          aria-label={label ? `Copy ${label}` : "Copy value"}
          disabled={!value}
          onClick={copy}
        >
          <Icon name="copy" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}
