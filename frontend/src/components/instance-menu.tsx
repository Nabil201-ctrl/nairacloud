"use client"

import * as React from "react"
import Link from "next/link"

import { cn } from "@/lib/utils"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Icon } from "@/components/shared/icon"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"

type InstanceMenuProps = {
  instance: {
    id: string
    hostname: string
    status: string
    ip?: string | null
  }
  onAction?: (action: "START" | "STOP" | "REBOOT") => void
}

export function InstanceMenu({ instance, onAction }: InstanceMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 px-2">
          Actions
          <Icon name="chevron-down" size={12} className="ml-1" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onAction?.("START")} disabled={instance.status.toUpperCase() === "RUNNING"}>
          Start
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction?.("STOP")} disabled={instance.status.toUpperCase() === "STOPPED"}>
          Stop
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction?.("REBOOT")}>
          Restart
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <Link href={`/dashboard/instances/${instance.id}`} className="block w-full text-left">
            View details
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
