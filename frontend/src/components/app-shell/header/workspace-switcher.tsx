"use client"

import Link from "next/link"

import { useCurrentAccount } from "@/features/workspace/workspace"
import { Icon } from "@/components/shared/icon"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { CrumbTrigger } from "@/components/app-shell/header/crumb"

/** First breadcrumb segment: the signed-in account. */
export function WorkspaceSwitcher() {
  const { data: account, isPending } = useCurrentAccount()
  const name = account?.name ?? account?.email ?? "Your account"

  return (
    <li className="min-w-0">
      <DropdownMenu>
        <CrumbTrigger label={`Account: ${name}`}>
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand to-emerald-400 text-[0.625rem] font-semibold text-white">
            {name.replace(/^your\s+/i, "").charAt(0).toUpperCase()}
          </span>
          {isPending ? (
            <Skeleton className="h-4 w-20" />
          ) : (
            <>
              <span className="hidden truncate sm:inline">{name}</span>
            </>
          )}
        </CrumbTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="text-xs text-muted-foreground">Account</DropdownMenuLabel>
            <DropdownMenuItem render={<Link href="/dashboard" />}>
              <span className="truncate">{name}</span>
              <Icon name="check" size="xs" className="ml-auto" />
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href="/dashboard/usage" />}>
            <Icon name="gauge" />
            Usage
          </DropdownMenuItem>
          <DropdownMenuItem render={<Link href="/dashboard/settings" />}>
            <Icon name="settings" />
            Settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
