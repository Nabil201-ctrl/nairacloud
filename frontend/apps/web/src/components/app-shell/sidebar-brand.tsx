"use client"

import Image from "next/image"
import Link from "next/link"

import { useCurrentAccount } from "@/features/workspace/workspace"
import { Skeleton } from "@/components/ui/skeleton"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

/** Top of the sidebar: the product and the signed-in account. */
export function SidebarBrand() {
  const { data: account, isPending } = useCurrentAccount()

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton size="lg" render={<Link href="/dashboard" />} tooltip="NairaCloud" className="group-data-[collapsible=icon]:justify-center">
          <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md">
            <Image src="/logo.png" alt="" width={32} height={32} className="size-8 object-contain" priority />
          </span>
          <span className="grid min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-semibold tracking-tight">NairaCloud</span>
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
