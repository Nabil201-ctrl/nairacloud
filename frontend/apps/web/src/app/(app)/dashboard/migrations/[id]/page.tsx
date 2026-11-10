"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import { toast } from "sonner"

import { Page, PageHeader } from "@/components/app-shell/page"
import { LinkButton } from "@/components/dashboard"
import { Button } from "@/components/ui/button"
import { StatusDot, TableSkeleton } from "@/components/ui"
import { ErrorState } from "@/components/error-state"
import { useInstances } from "@/features/instances/instances"
import {
  useApproveMigration,
  useAssessMigration,
  useConfirmMigrationHostKey,
  useCutoverMigration,
  useDiscoverMigration,
  useExecuteMigration,
  useMigration,
  useMigrationLogs,
  useMigrationManifest,
  useResumeMigration,
  useVerifyMigration,
  type CompatibilityReport,
  type MigrationManifest,
} from "@/features/migrations/migrations"
import { errorMessage } from "@/lib/errors"
import { notifyError } from "@/lib/notify-error"
import { cn } from "@/lib/utils"

const ACTIVE = new Set(["DISCOVERING", "ASSESSING", "QUEUED", "RUNNING"])

function label(value: string) {
  return value.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())
}

function formatDate(value?: string | null) {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
}

function compatibilityTone(value: string) {
  if (value === "READY") return "text-success"
  if (value === "REQUIRES_INPUT") return "text-warning"
  return "text-text-muted"
}

export default function MigrationDetailPage() {
  const params = useParams<{ id: string }>()
  const id = String(params.id)
  const { data: migration, isPending, isError, error, refetch } = useMigration(id)
  const manifestQuery = useMigrationManifest(id, Boolean(migration))
  const logsQuery = useMigrationLogs(id)
  const { data: instances } = useInstances()

  const discover = useDiscoverMigration(id)
  const confirmHostKey = useConfirmMigrationHostKey(id)
  const assess = useAssessMigration(id)
  const approve = useApproveMigration(id)
  const execute = useExecuteMigration(id)
  const resume = useResumeMigration(id)
  const verify = useVerifyMigration(id)
  const cutover = useCutoverMigration(id)

  const [destinationId, setDestinationId] = React.useState("")
  const [selectedApps, setSelectedApps] = React.useState<Set<string>>(new Set())
  const [selectedDbs, setSelectedDbs] = React.useState<Set<string>>(new Set())
  const [confirmPlan, setConfirmPlan] = React.useState(false)
  const [verified, setVerified] = React.useState(false)
  const [verifyNotes, setVerifyNotes] = React.useState("")
  const [dnsChanged, setDnsChanged] = React.useState(false)
  const [confirmCutover, setConfirmCutover] = React.useState(false)

  const manifest = manifestQuery.data as MigrationManifest | undefined
  const report = manifest?.compatibility as CompatibilityReport | null | undefined
  const runningInstances = (instances?.items ?? []).filter((instance) => instance.status === "RUNNING")

  React.useEffect(() => {
    if (!migration) return
    if (!destinationId && migration.destinationInstanceId) setDestinationId(migration.destinationInstanceId)
  }, [migration, destinationId])

  React.useEffect(() => {
    if (!report) return
    setSelectedApps(new Set(report.applications.filter((a) => a.compatibility === "READY").map((a) => a.applicationId)))
    setSelectedDbs(new Set(report.databases.filter((d) => d.compatibility === "READY").map((d) => d.databaseId)))
  }, [report])

  if (isPending) {
    return (
      <Page>
        <PageHeader title="Migration" />
        <TableSkeleton rows={6} columns={3} />
      </Page>
    )
  }

  if (isError || !migration) {
    return (
      <Page>
        <ErrorState
          title="Couldn't load this migration"
          message={errorMessage(error, "We couldn't load this migration.")}
          onRetry={() => void refetch()}
          className="max-w-2xl"
        />
      </Page>
    )
  }

  const toggle = (set: Set<string>, value: string, apply: (next: Set<string>) => void) => {
    const next = new Set(set)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    apply(next)
  }

  const run = async (fn: () => Promise<unknown>, success: string) => {
    try {
      await fn()
      toast.success(success)
      void refetch()
      void manifestQuery.refetch()
    } catch (err) {
      notifyError(err, "That migration action didn't complete.")
    }
  }

  const canApprove = confirmPlan && (selectedApps.size > 0 || selectedDbs.size > 0) && Boolean(destinationId || migration.destinationInstanceId)
  const isActive = ACTIVE.has(migration.status)
  const progress = migration.status === "COMPLETED" ? 100 : migration.progress

  return (
    <Page>
      <PageHeader
        title={migration.name || migration.source.label || migration.source.host}
        description={`${migration.source.username}@${migration.source.host}:${migration.source.port} → NairaCloud`}
        actions={
          <div className="flex items-center gap-2">
            <LinkButton href="/dashboard/migrations" className="h-9">All migrations</LinkButton>
          </div>
        }
      />

      <div className="rounded-lg border border-border-secondary p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <StatusDot status={migration.status} />
            <span className="font-medium text-text">{label(migration.status)}</span>
            <span className="text-text-muted">· {label(migration.stage)}</span>
          </div>
          <span className="text-xs text-text-muted">Updated {formatDate(migration.updatedAt)}</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface">
          <div
            className={cn("h-full rounded-full transition-all", migration.status === "FAILED" ? "bg-destructive" : "bg-brand")}
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
        {migration.error?.message && (
          <div className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <p className="font-medium">{migration.error.code ?? "Migration failed"}</p>
            <p className="mt-1">{migration.error.message}</p>
            {migration.error.retryable && (
              <Button className="mt-3" size="sm" loading={resume.isPending} onClick={() => void run(() => resume.mutateAsync(undefined), "Migration resumed")}>
                Resume
              </Button>
            )}
          </div>
        )}
        {migration.warnings.length > 0 && (
          <ul className="mt-4 space-y-1 text-xs text-warning">
            {migration.warnings.map((warning) => (
              <li key={warning}>• {warning}</li>
            ))}
          </ul>
        )}
      </div>

      {isActive && (
        <div className="rounded-lg border border-border-secondary p-5">
          <p className="text-sm text-text">Working on it. This page updates automatically.</p>
          <p className="mt-1 text-xs text-text-muted">You can close this tab; the worker keeps running in the background.</p>
        </div>
      )}

      {migration.status === "DRAFT" && migration.source.hostKeyFingerprintPending && !migration.source.hostKeyFingerprint && (
        <section className="rounded-lg border border-warning/40 bg-warning/5 p-5">
          <h2 className="text-lg font-medium">Confirm source host key</h2>
          <p className="mt-1 text-sm text-text-muted">
            We connected once and captured this fingerprint. Confirm it matches your server before discovery continues.
            Later connections reject a different key.
          </p>
          <p className="mt-3 break-all font-mono text-xs text-text">
            SHA256:{migration.source.hostKeyFingerprintPending}
          </p>
          <Button
            className="mt-4"
            loading={confirmHostKey.isPending}
            onClick={() =>
              void run(
                () =>
                  confirmHostKey.mutateAsync({
                    fingerprint: migration.source.hostKeyFingerprintPending!,
                  }),
                "Host key confirmed",
              )
            }
          >
            Confirm fingerprint
          </Button>
        </section>
      )}

      {migration.status === "DRAFT" && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">1. Read-only discovery</h2>
          <p className="mt-1 text-sm text-text-muted">
            We connect over SSH and inventory applications, runtimes, databases, containers, proxy config and open ports. Nothing is copied or changed.
            {migration.source.hostKeyFingerprint
              ? " Host key is confirmed."
              : " First run captures the host key for you to confirm."}
          </p>
          <Button
            className="mt-4"
            loading={discover.isPending}
            disabled={Boolean(migration.source.hostKeyFingerprintPending) && !migration.source.hostKeyFingerprint}
            onClick={() => void run(() => discover.mutateAsync(undefined), "Discovery queued")}
          >
            {migration.source.hostKeyFingerprint ? "Run discovery" : "Connect and capture host key"}
          </Button>
        </section>
      )}

      {["DISCOVERED", "ASSESSED", "AWAITING_APPROVAL"].includes(migration.status) && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">2. Choose a destination</h2>
          <p className="mt-1 text-sm text-text-muted">
            Pick a running NairaCloud instance. We assess what can move and what needs manual work.
            {migration.status !== "DISCOVERED" ? " You can change the destination and re-assess." : ""}
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="grid flex-1 gap-2 text-sm">
              <span className="text-text-muted">Destination instance</span>
              <select
                value={destinationId}
                onChange={(event) => setDestinationId(event.target.value)}
                className="h-9 rounded-md border border-border-secondary bg-control px-3 text-sm text-text focus:outline-none"
              >
                <option value="">Select an instance</option>
                {runningInstances.map((instance) => (
                  <option key={instance.id} value={instance.id}>
                    {instance.hostname ?? instance.id} — {instance.image ?? "instance"}
                  </option>
                ))}
              </select>
            </label>
            <Button
              loading={assess.isPending}
              disabled={!destinationId && !migration.destinationInstanceId}
              onClick={() => void run(() => assess.mutateAsync({ destinationInstanceId: destinationId || migration.destinationInstanceId || undefined }), "Assessment complete")}
            >
              {migration.status === "DISCOVERED" ? "Assess compatibility" : "Re-assess"}
            </Button>
          </div>
        </section>
      )}

      {manifest?.aiInsights?.summary && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">AI review</h2>
          <p className="mt-1 text-sm text-text">{manifest.aiInsights.summary}</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {manifest.aiInsights.highlights.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-text">Highlights</h3>
                <ul className="mt-2 space-y-1 text-xs text-text-muted">
                  {manifest.aiInsights.highlights.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
            {manifest.aiInsights.risks.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-text">Risks</h3>
                <ul className="mt-2 space-y-1 text-xs text-warning">
                  {manifest.aiInsights.risks.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
            {manifest.aiInsights.nextSteps.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-text">Suggested next steps</h3>
                <ul className="mt-2 space-y-1 text-xs text-text-muted">
                  {manifest.aiInsights.nextSteps.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <p className="mt-3 text-xs text-text-muted">
            Same Groq helper used for node onboarding. It never sees passwords or .env values, and it cannot approve privileged or Docker workloads on its own.
          </p>
        </section>
      )}

      {manifest && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">Inventory</h2>
          <p className="mt-1 text-sm text-text-muted">
            {manifest.applications.length} application{manifest.applications.length === 1 ? "" : "s"} · {manifest.databases.length} database{manifest.databases.length === 1 ? "" : "s"} · {manifest.networking.domains.length} domain{manifest.networking.domains.length === 1 ? "" : "s"}
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium text-text">Applications</h3>
              {manifest.applications.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">No applications detected.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {manifest.applications.map((app) => (
                    <li key={app.id} className="rounded-md border border-border-secondary p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-text">{app.name}</span>
                        <span className="text-xs text-text-muted">{app.kind} · {app.manager}</span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-text-muted">{app.rootPath ?? "directory unknown"}</p>
                      {app.domains.length > 0 && <p className="mt-1 text-xs text-text-muted">Domains: {app.domains.join(", ")}</p>}
                      {app.notes.length > 0 && <p className="mt-1 text-xs text-warning">{app.notes.join(" ")}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-sm font-medium text-text">Databases</h3>
              {manifest.databases.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">No databases detected.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {manifest.databases.map((db) => (
                    <li key={db.id} className="rounded-md border border-border-secondary p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-text">{db.engine}</span>
                        <span className="text-xs text-text-muted">{db.version ?? "version unknown"}</span>
                      </div>
                      <p className="mt-1 text-xs text-text-muted">{db.envFile ? `Connection in ${db.envFile}` : "Connection details not found"}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="mt-4 grid gap-2 text-xs text-text-muted sm:grid-cols-4">
            <div className="rounded-md border border-border-secondary p-3">CPU <span className="block text-base text-text">{manifest.requirements?.cpu ?? "—"}</span></div>
            <div className="rounded-md border border-border-secondary p-3">RAM <span className="block text-base text-text">{manifest.requirements?.ramMb ?? "—"} MB</span></div>
            <div className="rounded-md border border-border-secondary p-3">Disk <span className="block text-base text-text">{manifest.requirements?.storageGb ?? "—"} GB</span></div>
            <div className="rounded-md border border-border-secondary p-3">Docker <span className="block text-base text-text">{manifest.requirements?.needsDocker ? "Required" : "Not needed"}</span></div>
          </div>
        </section>
      )}

      {report && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">3. Review compatibility</h2>
          <p className="mt-1 text-sm text-text-muted">
            {report.ready ? "Everything selected can be migrated automatically." : "Some items need manual work before they can be migrated."}
            {report.destinationNodeName ? ` Target node: ${report.destinationNodeName} (${report.targetCluster?.runtime ?? "runtime"}).` : ""}
          </p>

          {report.blockers.length > 0 && (
            <div className="mt-4 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              <p className="font-medium">Blockers</p>
              <ul className="mt-1 space-y-1">
                {report.blockers.map((blocker) => <li key={blocker}>• {blocker}</li>)}
              </ul>
            </div>
          )}

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium text-text">Applications</h3>
              <ul className="mt-2 space-y-2">
                {report.applications.map((app) => (
                  <li key={app.applicationId} className="rounded-md border border-border-secondary p-3 text-sm">
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={selectedApps.has(app.applicationId)}
                        disabled={app.compatibility !== "READY"}
                        onChange={() => toggle(selectedApps, app.applicationId, setSelectedApps)}
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-text">{app.name}</span>
                          <span className={cn("text-xs", compatibilityTone(app.compatibility))}>{label(app.compatibility)}</span>
                        </span>
                        <span className="mt-1 block text-xs text-text-muted">{app.reasons.join(" ")}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-medium text-text">Databases</h3>
              {report.databases.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">No databases selected.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {report.databases.map((db) => (
                    <li key={db.databaseId} className="rounded-md border border-border-secondary p-3 text-sm">
                      <label className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={selectedDbs.has(db.databaseId)}
                          disabled={db.compatibility !== "READY"}
                          onChange={() => toggle(selectedDbs, db.databaseId, setSelectedDbs)}
                        />
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-text">{db.engine}</span>
                            <span className={cn("text-xs", compatibilityTone(db.compatibility))}>{label(db.compatibility)}</span>
                          </span>
                          <span className="mt-1 block text-xs text-text-muted">{db.reasons.join(" ")}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {["ASSESSED", "AWAITING_APPROVAL"].includes(migration.status) && (
            <div className="mt-5 space-y-3 border-t border-border-secondary pt-4">
              {!migration.destinationInstanceId && (
                <label className="grid gap-2 text-sm">
                  <span className="text-text-muted">Destination instance</span>
                  <select
                    value={destinationId}
                    onChange={(event) => setDestinationId(event.target.value)}
                    className="h-9 rounded-md border border-border-secondary bg-control px-3 text-sm text-text focus:outline-none"
                  >
                    <option value="">Select an instance</option>
                    {runningInstances.map((instance) => (
                      <option key={instance.id} value={instance.id}>
                        {instance.hostname ?? instance.id} — {instance.image ?? "instance"}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="flex items-start gap-2 text-sm text-text-muted">
                <input type="checkbox" className="mt-1" checked={confirmPlan} onChange={(event) => setConfirmPlan(event.target.checked)} />
                <span>I confirm this plan. I understand NairaCloud reads my source server, copies selected files and databases, and does not change DNS or stop the source.</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  loading={approve.isPending}
                  disabled={!canApprove}
                  onClick={() =>
                    void run(
                      () =>
                        approve.mutateAsync({
                          selectedApplicationIds: [...selectedApps],
                          selectedDatabaseIds: [...selectedDbs],
                          destinationInstanceId: destinationId || migration.destinationInstanceId || undefined,
                          confirm: true,
                        }),
                      "Migration plan approved",
                    )
                  }
                >
                  Approve plan
                </Button>
                {migration.approvedAt && (
                  <Button loading={execute.isPending} onClick={() => void run(() => execute.mutateAsync(undefined), "Migration started")}>
                    Start migration
                  </Button>
                )}
              </div>
            </div>
          )}

          {migration.approvedAt && !["ASSESSED", "AWAITING_APPROVAL", "QUEUED", "RUNNING", "FAILED", "COMPLETED"].includes(migration.status) && (
            <p className="mt-4 text-xs text-text-muted">Plan approved {formatDate(migration.approvedAt)}.</p>
          )}
        </section>
      )}

      {migration.status === "AWAITING_VERIFICATION" && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">4. Verify the destination</h2>
          <p className="mt-1 text-sm text-text-muted">Open the destination site or app and test the important flows before cutting over.</p>
          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={verified} onChange={(event) => setVerified(event.target.checked)} />
            <span>I tested the destination and it works.</span>
          </label>
          <textarea
            value={verifyNotes}
            onChange={(event) => setVerifyNotes(event.target.value)}
            placeholder="Optional notes (what you tested)"
            className="mt-3 min-h-20 w-full rounded-md border border-border-secondary bg-control p-3 text-sm text-text focus:outline-none"
          />
          <Button
            className="mt-3"
            loading={verify.isPending}
            disabled={!verified}
            onClick={() => void run(() => verify.mutateAsync({ confirmed: true, notes: verifyNotes || undefined }), "Destination verified")}
          >
            Confirm verification
          </Button>
        </section>
      )}

      {migration.status === "CUTOVER_PENDING" && (
        <section className="rounded-lg border border-border-secondary p-5">
          <h2 className="text-lg font-medium">5. Cut over</h2>
          <p className="mt-1 text-sm text-text-muted">NairaCloud never changes DNS automatically. Update your DNS or traffic yourself, then confirm here.</p>
          {manifest?.networking.domains.length ? (
            <p className="mt-3 text-sm text-text">Domains to point at the destination: <span className="font-mono text-xs">{manifest.networking.domains.join(", ")}</span></p>
          ) : null}
          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={dnsChanged} onChange={(event) => setDnsChanged(event.target.checked)} />
            <span>I changed DNS/traffic myself.</span>
          </label>
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={confirmCutover} onChange={(event) => setConfirmCutover(event.target.checked)} />
            <span>I confirm the cutover. Keep my source server running until I am satisfied.</span>
          </label>
          <Button
            className="mt-4"
            loading={cutover.isPending}
            disabled={!dnsChanged || !confirmCutover}
            onClick={() => void run(() => cutover.mutateAsync({ dnsChangedByCustomer: true, confirm: true }), "Cutover confirmed")}
          >
            Complete cutover
          </Button>
        </section>
      )}

      {migration.status === "COMPLETED" && (
        <div className="rounded-lg border border-success/30 bg-success/5 p-5 text-sm text-text">
          <p className="font-medium">Migration complete</p>
          <p className="mt-1 text-text-muted">Source credentials were wiped. Your source server is untouched; shut it down only when you are ready.</p>
        </div>
      )}

      <section className="rounded-lg border border-border-secondary p-5">
        <h2 className="text-lg font-medium">Activity log</h2>
        <p className="mt-1 text-sm text-text-muted">Credentials are redacted. Updates every few seconds.</p>
        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
          {(logsQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-text-muted">No activity yet.</p>
          ) : (
            [...(logsQuery.data ?? [])].reverse().map((entry) => (
              <div key={entry.id} className="flex gap-3 text-xs">
                <span className="w-32 shrink-0 text-text-muted">{formatDate(entry.createdAt)}</span>
                <span className={cn("w-20 shrink-0 uppercase", entry.level === "error" ? "text-destructive" : entry.level === "warn" ? "text-warning" : "text-text-muted")}>{entry.level}</span>
                <span className="min-w-0 text-text">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </Page>
  )
}
