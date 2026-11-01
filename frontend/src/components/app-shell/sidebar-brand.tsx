"use client"

import Link from "next/link"

import { useCurrentAccount } from "@/features/workspace/workspace"
import { NodeGraph } from "@/components/shared/node-graph"
import { Skeleton } from "@/components/ui/skeleton"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

/** Top of the sidebar: the product and the signed-in account. */
export function SidebarBrand() {
  const { data: account, isPending } = useCurrentAccount()

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" render={<Link href="/dashboard" />} tooltip="nairacloud" className="group-data-[collapsible=icon]:justify-center">
          <span className="flex size-8 shrink-0 items-center justify-center [&_svg]:size-6!">
            <NodeGraph layout="mark" size="mark" state="live" className="size-6" />
          </span>
          <span className="grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-semibold tracking-tight">nairacloud</span>
            {isPending ? (
              <Skeleton className="mt-1 h-3 w-10" />
            ) : (
              <span className="truncate text-xs text-muted-foreground">{account?.name ?? account?.email ?? "Your account"}</span>
            )}
          </span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
