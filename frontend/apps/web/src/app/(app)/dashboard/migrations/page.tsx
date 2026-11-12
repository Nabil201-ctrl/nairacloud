"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Page, PageHeader } from "@/components/app-shell/page"
import { LinkButton, SecondaryButton } from "@/components/dashboard"
import { EmptyState, StatusDot, TableSkeleton } from "@/components/ui"
import { ErrorState } from "@/components/error-state"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useDeleteMigration, useMigrations, type Migration } from "@/features/migrations/migrations"
import { errorMessage } from "@/lib/errors"
import { notifyError } from "@/lib/notify-error"
import { useDashboardAccess } from "@/features/settings/public-settings"
import { AccessNotice } from "@/components/shared/access-notice"

function formatDate(iso?: string | null) {
  if (!iso) return "—"
  const value = new Date(iso)
  if (Number.isNaN(value.getTime())) return "—"
  return value.toLocaleDateString("en-NG", { month: "short", day: "numeric", year: "numeric" })
}

function statusLabel(status: string) {
  return status.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())
}

function progressFor(migration: Migration) {
  if (migration.status === "COMPLETED") return 100
  return Math.max(0, Math.min(100, migration.progress ?? 0))
}

export default function MigrationsPage() {
  const access = useDashboardAccess()
  const { data, isPending, isError, error, refetch } = useMigrations()
  const deleteMigration = useDeleteMigration()
  const [pendingDelete, setPendingDelete] = React.useState<Migration | null>(null)

  const migrations = data ?? []

  const confirmDelete = async () => {
    if (!pendingDelete) return
    try {
      await deleteMigration.mutateAsync(pendingDelete.id)
      toast.success("Migration deleted")
    } catch (err) {
      notifyError(err, "We couldn't delete that migration.")
    } finally {
      setPendingDelete(null)
    }
  }

  return (
    <Page>
      {!access.actionEnabled("migrations.create") && <AccessNotice>Creating migrations is unavailable because an administrator temporarily disabled it.</AccessNotice>}
      <PageHeader
        title="Migrations"
        description="Move a server into NairaCloud. We connect over SSH, take a read-only inventory, show you exactly what will move, and only cut over when you confirm."
        actions={access.actionEnabled("migrations.create") ? <LinkButton href="/dashboard/migrations/new">New migration</LinkButton> : undefined}
      />

      {isPending ? (
        <TableSkeleton rows={5} columns={5} />
      ) : isError ? (
        <ErrorState
          title="Couldn't load your migrations"
          message={errorMessage(error, "We couldn't load your migrations. Check your connection and try again.")}
          onRetry={() => void refetch()}
          className="max-w-2xl"
        />
      ) : migrations.length === 0 ? (
        <EmptyState
          title="No migrations yet"
          body="Start a migration to inventory an existing server and see what NairaCloud can move for you."
          action={<LinkButton href="/dashboard/migrations/new">New migration</LinkButton>}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border-secondary">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-surface/40 text-xs text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Progress</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border-secondary">
              {migrations.map((migration) => (
                <tr key={migration.id} className="transition-colors hover:bg-surface/30">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/migrations/${migration.id}`} className="grid gap-0.5">
                      <span className="font-medium text-text">
                        {migration.name || migration.source.label || migration.source.host}
                      </span>
                      <span className="font-mono text-xs text-text-muted">
                        {migration.source.username}@{migration.source.host}:{migration.source.port}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2 text-text">
                      <StatusDot status={migration.status} />
                      {statusLabel(migration.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-text-muted">{migration.stage.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-surface">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${progressFor(migration)}%` }} />
                      </div>
                      <span className="text-xs tabular-nums text-text-muted">{progressFor(migration)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-text-muted">{formatDate(migration.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <LinkButton href={`/dashboard/migrations/${migration.id}`} className="h-8 px-3 text-xs">
                        Open
                      </LinkButton>
                      <SecondaryButton
                        className="h-8 px-3 text-xs"
                        disabled={["DISCOVERING", "ASSESSING", "QUEUED", "RUNNING"].includes(migration.status)}
                        onClick={() => setPendingDelete(migration)}
                      >
                        Delete
                      </SecondaryButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this migration?"
        body="This removes the migration record and any temporary files. The source server and destination instance are not changed."
        confirmLabel="Delete"
        destructive
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </Page>
  )
}
