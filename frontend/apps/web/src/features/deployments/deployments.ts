import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";

import { apiFetch } from "@/lib/api-client";
import { notifyError } from "@/lib/notify-error";

export const deploymentCommitSchema = z.object({
  sha: z.string(),
  message: z.string(),
  branch: z.string(),
  author: z
    .object({ name: z.string().nullable(), avatarUrl: z.string().nullable() })
    .nullable(),
});

export type DeploymentCommit = z.infer<typeof deploymentCommitSchema>;

export const deploymentConfigSchema = z.object({
  runtimeVersion: z.string().nullable(),
  buildCommand: z.string().nullable(),
  startCommand: z.string().nullable(),
  port: z.number().nullable(),
});

export type DeploymentConfig = z.infer<typeof deploymentConfigSchema>;

export const deploymentSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  runtime: z.string(),
  state: z.string(),
  live: z.boolean(),
  commit: deploymentCommitSchema,
  trigger: z.string(),
  createdAt: z.string(),
  durationSeconds: z.number().nullable(),
  url: z.string().nullable(),
  config: deploymentConfigSchema,
  previousLiveId: z.string().nullable(),
  instanceId: z.string().nullable(),
});

export type Deployment = z.infer<typeof deploymentSchema>;

export const deploymentListSchema = z.array(deploymentSchema);

export type DeploymentList = z.infer<typeof deploymentListSchema>;

export const deploymentInProgress = (state: string) =>
  ["QUEUED", "BUILDING", "DEPLOYING"].includes(state);

export const deploymentKeys = {
  all: ["deployments"] as const,
  list: (projectId?: string) =>
    [...deploymentKeys.all, "list", projectId ?? "all"] as const,
  detail: (id: string) => [...deploymentKeys.all, "detail", id] as const,
  logs: (id: string) => [...deploymentKeys.all, "logs", id] as const,
};

export const deploymentListQuery = (projectId?: string) =>
  queryOptions({
    queryKey: deploymentKeys.list(projectId),
    queryFn: () =>
      apiFetch<DeploymentList>(
        `/v1/deployments${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`,
        { schema: deploymentListSchema },
      ),
    refetchInterval: (query) => query.state.data?.some(({ state }) => deploymentInProgress(state)) ? 4000 : false,
  });

export function useDeployments(projectId?: string) {
  return useQuery(deploymentListQuery(projectId));
}

export const deploymentDetailQuery = (id: string) =>
  queryOptions({
    queryKey: deploymentKeys.detail(id),
    queryFn: () =>
      apiFetch<Deployment>(`/v1/deployments/${id}`, {
        schema: deploymentSchema,
      }),
    enabled: Boolean(id),
  });

export function useDeployment(id: string) {
  return useQuery(deploymentDetailQuery(id));
}

export type RedeployInput = {
  branch?: string;
  trigger?: "git" | "manual" | "redeploy" | "rollback";
};

export function useRedeploy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RedeployInput }) =>
      apiFetch<Deployment>(
        `/v1/deployments/${id}/redeploy`,
        {
          method: "POST",
          json: input,
          schema: deploymentSchema,
        },
      ),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: deploymentKeys.all });
      void queryClient.invalidateQueries({
        queryKey: deploymentKeys.detail(id),
      });
    },
    onError: (error) => {
      notifyError(error, "We couldn't redeploy.");
    },
  });
}

export function useRollback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      apiFetch<Deployment>(
        `/v1/deployments/${id}/rollback`,
        {
          method: "POST",
          schema: deploymentSchema,
        },
      ),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: deploymentKeys.all });
      void queryClient.invalidateQueries({
        queryKey: deploymentKeys.detail(id),
      });
    },
    onError: (error) => {
      notifyError(error, "We couldn't roll back.");
    },
  });
}

export const deploymentLogsSchema = z.object({
  lines: z.array(
    z.object({
      n: z.number(),
      at: z.string(),
      step: z.string(),
      stream: z.string(),
      text: z.string(),
    }),
  ),
  steps: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      state: z.string(),
      startedAt: z.string().nullable(),
      endedAt: z.string().nullable(),
    }),
  ),
  done: z.boolean(),
});

export type DeploymentLogs = z.infer<typeof deploymentLogsSchema>;

export function useDeploymentLogs(deploymentId: string, live = false) {
  return useQuery<DeploymentLogs>({
    queryKey: deploymentKeys.logs(deploymentId),
    queryFn: () =>
      apiFetch<DeploymentLogs>(`/v1/deployments/${deploymentId}/logs`, {
        schema: deploymentLogsSchema,
      }),
    enabled: Boolean(deploymentId),
    refetchInterval: (q) => (!live && q.state.data?.done ? false : 4000),
  });
}
