"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { StatusDot, EmptyState, TableSkeleton } from "@/components/ui";
import { Page, PageHeader } from "@/components/app-shell/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ErrorState } from "@/components/error-state";
import {
  useProjects,
  useDeleteProject,
  useCheckNameAvailability,
  useCreateProject,
  useDeployProject,
  type Project,
} from "@/features/projects/projects";
import { useInstances, type Instance } from "@/features/instances/instances";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function statusLabel(state: string) {
  const key = (state ?? "").trim().toUpperCase();
  if (key === "RUNNING") return { label: "Running", color: "default" as const };
  if (key === "QUEUED" || key === "BUILDING" || key === "DEPLOYING")
    return { label: "Deploying", color: "secondary" as const };
  if (key === "FAILED" || key === "STOPPED")
    return { label: "Stopped", color: "destructive" as const };
  return { label: state || "—", color: "secondary" as const };
}

export default function ProjectsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deployTo = searchParams.get("deployTo") || undefined;
  const { data, isPending, isError, error, refetch } = useProjects();
  const deleteProject = useDeleteProject();
  const deployProject = useDeployProject();
  const [unboundProject, setUnboundProject] = useState<Project | null>(null);
  const [chosenInstanceId, setChosenInstanceId] = useState("");
  const deploy = (project: Project, targetInstanceId?: string) => {
    deployProject.mutate({ id: project.id, targetInstanceId }, {
      onSuccess: (deployment) => {
        setUnboundProject(null);
        router.push(`/dashboard/deployments?projectId=${encodeURIComponent(project.id)}&deploymentId=${encodeURIComponent(deployment.id)}`);
      },
    });
  };


  const projects: Project[] = data ?? [];
  const [open, setOpen] = useState(Boolean(deployTo));

  useEffect(() => {
    if (deployTo) setOpen(true);
  }, [deployTo]);

  const handleDelete = async (id: string) => {
    if (
      !window.confirm(
        "Delete this project? Its deployments will be removed too.",
      )
    )
      return;
    try {
      await deleteProject.mutateAsync(id);
      toast.success("Project deleted");
      void refetch();
    } catch {
      toast.error("Failed to delete project");
    }
  };

  if (isPending) return <TableSkeleton rows={4} columns={6} />;
  if (isError) {
    return (
      <ErrorState
        title="Couldn’t load your projects"
        message={error ? (error as Error).message : "Try again."}
        onRetry={() => void refetch()}
        className="max-w-2xl"
      />
    );
  }

  return (
    <Page width="wide">
      <PageHeader
        title="Projects"
        description="Your applications, each deployed onto a NairaCloud instance you already bought. Pick a running instance as the deploy target."
        actions={<Button onClick={() => setOpen(true)}>New project</Button>}
      />

      {projects.length === 0 ? (
        <EmptyState
          title="No projects yet"
          body="Create a project and choose a running NairaCloud instance to deploy it onto. Your app runs on the instance you already pay for."
          action={<Button onClick={() => setOpen(true)}>New project</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const { label, color } = statusLabel(p.state);
            return (
              <Card
                key={p.id}
                className="hover:bg-surface/40 transition-colors"
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium truncate">
                    {p.name}
                  </CardTitle>
                  <Badge variant={color}>{label}</Badge>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="space-y-2">
                    <div className="text-xs text-text-muted truncate">
                      {p.runtime}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-text-muted">Repo</span>
                      <span className="truncate font-mono text-[11px]">
                        {p.repository}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-text-muted">Branch</span>
                      <span className="font-mono text-[11px]">{p.branch}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-text-muted">Target</span>
                      <span className="font-mono text-[11px]">
                        {p.targetInstanceId ?? "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-text-muted">Status</span>
                      <StatusDot status={p.state} />
                      <span className="font-medium">{label}</span>
                    </div>
                  </div>
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noreferrer" className="mt-2 block truncate text-xs underline underline-offset-2">{p.url}</a>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" disabled={deployProject.isPending} onClick={() => {
                      if (p.targetInstanceId) deploy(p);
                      else { setChosenInstanceId(""); setUnboundProject(p); }
                    }}>
                      Deploy latest
                    </Button>
                    <Link
                      href={`/dashboard/deployments?projectId=${p.id}`}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-accent"
                    >
                      View deployments
                    </Link>
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="text-xs text-destructive underline underline-offset-4 hover:bg-destructive/10 rounded px-2 py-1"
                    >
                      Delete
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {unboundProject && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
          <div role="dialog" aria-modal="true" aria-label="Choose deploy target" className="grid w-full max-w-sm gap-4 rounded-lg border bg-background p-5">
            <Label htmlFor="existing-project-target">Deploy {unboundProject.name} to an instance</Label>
            <DeployTargetPicker id="existing-project-target" value={chosenInstanceId} onChange={(value) => setChosenInstanceId(value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setUnboundProject(null)}>Cancel</Button>
              <Button disabled={!chosenInstanceId || deployProject.isPending} onClick={() => deploy(unboundProject, chosenInstanceId)}>Deploy</Button>
            </div>
          </div>
        </div>
      )}
      <CreateProjectDialog
        open={open}
        onOpenChange={setOpen}
        defaultTargetInstanceId={deployTo}
      />
    </Page>
  );
}

function CreateProjectDialog({
  open,
  onOpenChange,
  defaultTargetInstanceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTargetInstanceId?: string;
}) {
  const router = useRouter();
  const createProject = useCreateProject();
  const checkName = useCheckNameAvailability();
  const instances = useDeployTargets();
  const [name, setName] = useState("");
  const [repository, setRepository] = useState("");
  const [branch, setBranch] = useState("main");
  const [runtime, setRuntime] = useState("nextjs");
  const [rootDirectory, setRootDirectory] = useState("");
  const [buildCommand, setBuildCommand] = useState("");
  const [startCommand, setStartCommand] = useState("");
  const [port, setPort] = useState("");
  const [targetInstanceId, setTargetInstanceId] = useState(
    defaultTargetInstanceId ?? "",
  );
  useEffect(() => setTargetInstanceId(defaultTargetInstanceId ?? ""), [defaultTargetInstanceId]);
  const eligibleTarget = instances.some((instance) => instance.id === targetInstanceId);
  const [checking, setChecking] = useState(false);
  const [nameStatus, setNameStatus] = useState<{
    available: boolean;
    url: string;
  } | null>(null);

  const handleCheckName = async () => {
    if (!name.trim()) {
      setNameStatus(null);
      return;
    }
    setChecking(true);
    try {
      const res = await checkName.mutateAsync(name.trim());
      setNameStatus({ available: res.available, url: res.url });
    } catch {
      setNameStatus(null);
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !branch.trim() || !eligibleTarget || createProject.isPending) return;
    try {
      const { project, deployment } = await createProject.mutateAsync({
        name: name.trim(),
        repository: repository.trim(),
        branch: branch.trim(),
        runtime: runtime.trim() || undefined,
        config: {
          buildCommand: buildCommand.trim() || null,
          startCommand: startCommand.trim() || null,
          port: port ? Number(port) : null,
          rootDirectory: rootDirectory.trim() || null,
        },
        env: [],
        targetInstanceId,
      });
      if (deployment.state === "FAILED") toast.error("The deployment could not be queued");
      else toast.success("Deployment queued");
      router.push(`/dashboard/deployments?projectId=${encodeURIComponent(project.id)}&deploymentId=${encodeURIComponent(deployment.id)}`);
      onOpenChange(false);
      setName("");
      setRepository("");
      setBranch("main");
      setRuntime("nextjs");
      setRootDirectory("");
      setBuildCommand("");
      setStartCommand("");
      setPort("");
      setTargetInstanceId(defaultTargetInstanceId ?? "");
      setNameStatus(null);
    } catch {
      // The mutation surfaces the deployment API error.
    }
  };

  return (
    <div
      className="fixed inset-0 z-50"
      aria-hidden={!open ? "true" : undefined}
    >
      {open ? (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm"
          onClick={() => onOpenChange(false)}
        />
      ) : null}
      <div
        className={cn(
          "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg max-h-[90vh] overflow-y-auto translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg rounded-lg sm:p-8",
          open ? "" : "hidden",
        )}
        role="dialog"
        aria-modal="true"
      >
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid grid-cols-1 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="project-name">Project name</Label>
              <Input
                id="project-name"
                value={name}
                onChange={(e) => { setName(e.target.value); setNameStatus(null); }}
                required
                placeholder="storefront"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-repo">Public GitHub repository</Label>
              <Input
                id="project-repo"
                value={repository}
                onChange={(e) => setRepository(e.target.value)}
                required
                placeholder="acme/storefront"
              />
              <p className="text-xs text-text-muted">
                Enter owner/repository or a GitHub URL.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="project-branch">Branch</Label>
                <Input
                  id="project-branch"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  required
                  placeholder="main"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="project-runtime">Runtime</Label>
                <select
                  id="project-runtime"
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={runtime}
                  onChange={(event) => setRuntime(event.target.value)}
                >
                  <option value="nextjs">Next.js</option>
                  <option value="node">Node.js</option>
                  <option value="vite">Vite</option>
                  <option value="static">Static site</option>
                  <option value="custom">Custom command</option>
                </select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-target">Deploy to instance</Label>
              <DeployTargetPicker id="project-target" value={targetInstanceId} onChange={setTargetInstanceId} />
              <p className="text-xs text-text-muted">
                Choose an instance with password authentication.{" "}
                <Link href="/dashboard/instances/new" className="underline underline-offset-2">Create an instance</Link>
              </p>
            </div>
            <details className="rounded-md border p-3" open={runtime === "custom" || undefined}>
              <summary className="cursor-pointer text-sm font-medium">Build and runtime settings</summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="grid gap-1">
                  <Label htmlFor="project-root">Root directory</Label>
                  <Input id="project-root" value={rootDirectory} onChange={(event) => setRootDirectory(event.target.value)} placeholder="apps/web" />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="project-port">Port</Label>
                  <Input id="project-port" type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} placeholder="3000" />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="project-build">Build command</Label>
                  <Input id="project-build" value={buildCommand} onChange={(event) => setBuildCommand(event.target.value)} placeholder="npm run build" />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="project-start">Start command</Label>
                  <Input id="project-start" required={runtime === "custom"} value={startCommand} onChange={(event) => setStartCommand(event.target.value)} placeholder="npm start" />
                </div>
              </div>
            </details>
            {name.trim() && (
              <div className="grid gap-2">
                <button
                  type="button"
                  onClick={handleCheckName}
                  disabled={checking}
                  className="flex items-center gap-2 text-xs text-muted-foreground underline underline-offset-4"
                >
                  {checking ? "Checking…" : `Check ${nameStatus?.url ?? name}`}
                </button>
                {nameStatus && (
                  <span
                    className={`text-xs font-medium ${nameStatus.available ? "text-success" : "text-destructive"}`}
                  >
                    {nameStatus.available ? "Available" : "Taken"} ·{" "}
                    {nameStatus.url}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || !repository.trim() || !branch.trim() || !eligibleTarget || createProject.isPending}
            >
              {createProject.isPending ? "Submitting…" : "Deploy project"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}


function useDeployTargets(): Instance[] {
  const { data } = useInstances();
  return data?.items.filter((instance) => instance.status?.toUpperCase() === "RUNNING" && instance.authMethod === "password") ?? [];
}

function DeployTargetPicker({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const instances = useDeployTargets();
  return (
    <Select value={value} onValueChange={(selected) => onChange(selected ?? "")}>
      <SelectTrigger id={id}><SelectValue placeholder="Choose a running instance" /></SelectTrigger>
      <SelectContent>
        {instances.length === 0 ? <SelectItem disabled>No eligible running instances</SelectItem> :
          instances.map((instance) => (
            <SelectItem key={instance.id} value={instance.id}>{instance.hostname ?? instance.id}</SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}
