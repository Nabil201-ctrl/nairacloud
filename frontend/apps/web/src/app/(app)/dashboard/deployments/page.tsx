"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { EmptyState, TableSkeleton } from "@/components/ui";
import { Page, PageHeader } from "@/components/app-shell/page";
import { LinkButton } from "@/components/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ErrorState } from "@/components/error-state";
import {
  useDeployments,
  useRedeploy,
  useRollback,
  useDeploymentLogs,
  type Deployment,
} from "@/features/deployments/deployments";

function statusLabel(state: string) {
  const key = (state ?? "").trim().toUpperCase();
  if (key === "RUNNING") return { label: "Running", color: "default" as const };
  if (key === "QUEUED" || key === "BUILDING" || key === "DEPLOYING")
    return { label: "Deploying", color: "secondary" as const };
  if (key === "FAILED") return { label: "Failed", color: "destructive" as const };
  if (key === "STOPPED")
    return { label: "Stopped", color: "destructive" as const };
  return { label: state || "—", color: "secondary" as const };
}

export default function DeploymentsPage() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get("projectId") || undefined;
  const { data, isPending, isError, error, refetch } =
    useDeployments(projectId);
  const [selectedId, setSelectedId] = useState(searchParams.get("deploymentId") ?? "");
  const redeploy = useRedeploy();
  const rollback = useRollback();

  const deployments: Deployment[] = data ?? [];

  const handleRedeploy = (id: string) => {
    redeploy.mutate({ id, input: { trigger: "redeploy" } }, {
      onSuccess: (deployment) => {
        setSelectedId(deployment.id);
        if (deployment.state === "FAILED") toast.error("The redeploy could not be queued");
        else toast.success("Redeploy queued");
      },
    });
  };

  const handleRollback = (id: string) => {
    if (!window.confirm("Restore this deployment's build?")) return;
    rollback.mutate({ id }, {
      onSuccess: (deployment) => {
        setSelectedId(deployment.id);
        if (deployment.state === "FAILED") toast.error("The rollback could not be queued");
        else toast.success("Rollback queued");
      },
    });
  };

  if (isPending) return <TableSkeleton rows={5} columns={6} />;
  if (isError) {
    return (
      <ErrorState
        title="Couldn’t load deployments"
        message={error ? (error as Error).message : "Try again."}
        onRetry={() => void refetch()}
        className="max-w-2xl"
      />
    );
  }

  return (
    <Page width="wide">
      <PageHeader
        title="Deployments"
        description={
          projectId
            ? "Build history for this project."
            : "Every deployment across your projects."
        }
        actions={
          projectId ? (
            <Link
              href="/dashboard/projects"
              className="text-sm text-muted-foreground hover:text-accent underline underline-offset-4"
            >
              Back to projects
            </Link>
          ) : undefined
        }
      />

      {deployments.length === 0 ? (
        <EmptyState
          title="No deployments"
          body="Deployments appear here when you create or redeploy a project."
          action={
            !projectId ? (
              <LinkButton href="/dashboard/projects">Go to projects</LinkButton>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Project</TableHead>
                <TableHead>Commit</TableHead>
                <TableHead className="w-32">Status</TableHead>
                <TableHead className="w-24">Trigger</TableHead>
                <TableHead className="w-32">Live</TableHead>
                <TableHead className="w-40">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {deployments.map((d) => {
                const { label, color } = statusLabel(d.state);
                return (
                  <TableRow key={d.id}>
                    <TableCell>
                      <Link
                        href={`/dashboard/projects`}
                        className="text-sm font-medium"
                      >
                        {d.projectName}
                      </Link>
                      <p className="text-[11px] text-text-muted">{d.runtime}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono truncate max-w-[120px]">
                          {d.commit?.sha?.slice(0, 7) ?? "—"}
                        </span>
                        <span className="truncate text-text-muted">
                          {d.commit?.message ?? "—"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={color}>{label}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-text-muted">
                      {d.trigger ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {d.live ? (
                        d.url ? (
                          <a href={d.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">Open site</a>
                        ) : <Badge variant="outline">Live</Badge>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          onClick={() => handleRedeploy(d.id)}
                          disabled={redeploy.isPending}
                        >
                          Redeploy
                        </Button>
                        {d.state === "STOPPED" && (
                          <Button size="sm" variant="outline" onClick={() => handleRollback(d.id)} disabled={rollback.isPending}>
                            Rollback
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setSelectedId(selectedId === d.id ? "" : d.id)}>
                          Logs
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {selectedId && <BuildLogs deploymentId={selectedId} live={deployments.some((deployment) => deployment.id === selectedId && deployment.live)} />}
    </Page>
  );
}


function BuildLogs({ deploymentId, live }: { deploymentId: string; live: boolean }) {
  const { data, isPending, isError, error, refetch } = useDeploymentLogs(deploymentId, live);
  return (
    <Card>
      <CardHeader><CardTitle>Deployment logs</CardTitle></CardHeader>
      <CardContent>
        {isPending ? <p className="text-sm text-muted-foreground">Loading logs…</p> : isError ? (
          <ErrorState title="Couldn’t load logs" message={error.message} onRetry={() => void refetch()} />
        ) : data.lines.length ? (
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 text-xs">
            {data.lines.map((line) => <span key={line.n} className={line.stream === "stderr" ? "block text-destructive" : "block"}>{line.text}</span>)}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">{data.done ? "This deployment has no available log output." : "Waiting for build output…"}</p>
        )}
      </CardContent>
    </Card>
  );
}
