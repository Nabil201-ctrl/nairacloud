import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";

import { apiFetch } from "@/lib/api-client";
import { notifyError } from "@/lib/notify-error";
import { deploymentInProgress, deploymentKeys, deploymentSchema } from "@/features/deployments/deployments";

export const projectEnvVarSchema = z.object({
  key: z.string().min(1),
  value: z.string().nullable(),
});

export type ProjectEnvVar = z.infer<typeof projectEnvVarSchema>;

export const projectConfigSchema = z.object({
  buildCommand: z.string().nullable(),
  startCommand: z.string().nullable(),
  port: z.number().nullable(),
  rootDirectory: z.string().nullable(),
});

export type ProjectConfig = z.infer<typeof projectConfigSchema>;

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  runtime: z.string(),
  state: z.string(),
  url: z.string().nullable(),
  repository: z.string(),
  branch: z.string(),
  targetInstanceId: z.string().nullable(),
  updatedAt: z.string(),
  config: projectConfigSchema,
  env: z.array(projectEnvVarSchema),
  envCount: z.number(),
});

export type Project = z.infer<typeof projectSchema>;

export const projectListSchema = z.array(projectSchema);

export type ProjectList = z.infer<typeof projectListSchema>;

export const projectKeys = {
  all: ["projects"] as const,
  list: () => [...projectKeys.all, "list"] as const,
  detail: (id: string) => [...projectKeys.all, "detail", id] as const,
  env: (id: string) => [...projectKeys.all, "env", id] as const,
};

export const projectListQuery = () =>
  queryOptions({
    queryKey: projectKeys.list(),
    queryFn: () =>
      apiFetch<ProjectList>("/v1/projects", { schema: projectListSchema }),
    refetchInterval: (query) => query.state.data?.some(({ state }) => deploymentInProgress(state)) ? 5000 : false,
  });

export function useProjects() {
  return useQuery(projectListQuery());
}

export const projectDetailQuery = (id: string) =>
  queryOptions({
    queryKey: projectKeys.detail(id),
    queryFn: () =>
      apiFetch<Project>(`/v1/projects/${id}`, { schema: projectSchema }),
    enabled: Boolean(id),
  });

export function useProject(id: string) {
  return useQuery(projectDetailQuery(id));
}

export const createProjectSchema = z.object({
  name: z.string().min(2).max(120),
  repository: z.string().min(1),
  branch: z.string().min(1),
  runtime: z.string().min(1).optional(),
  config: projectConfigSchema,
  env: z.array(projectEnvVarSchema),
  targetInstanceId: z.string().min(1),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const createProjectResponseSchema = z.object({
  project: projectSchema,
  deployment: deploymentSchema,
});

export type CreateProjectResponse = z.infer<typeof createProjectResponseSchema>;

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      apiFetch<CreateProjectResponse>("/v1/projects", {
        method: "POST",
        json: input,
        schema: createProjectResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
      void queryClient.invalidateQueries({ queryKey: deploymentKeys.all });
    },
    onError: (error) => {
      notifyError(error, "We couldn't create your project.");
    },
  });
}

export function useDeployProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, targetInstanceId }: { id: string; targetInstanceId?: string }) =>
      apiFetch(`/v1/projects/${encodeURIComponent(id)}/deploy`, {
        method: "POST",
        json: { targetInstanceId },
        schema: deploymentSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
      void queryClient.invalidateQueries({ queryKey: deploymentKeys.all });
    },
    onError: (error) => notifyError(error, "We couldn't deploy your project."),
  });
}

export const updateProjectSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  branch: z.string().min(1).optional(),
  config: projectConfigSchema.optional(),
  env: z.array(projectEnvVarSchema).optional(),
});

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export function useUpdateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & UpdateProjectInput) =>
      apiFetch<Project>(`/v1/projects/${id}`, {
        method: "PATCH",
        json: input,
        schema: projectSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(id) });
    },
    onError: (error) => {
      notifyError(error, "We couldn't update your project.");
    },
  });
}

export const deleteProjectSchema = z.object({
  deleted: z.boolean(),
  id: z.string(),
});

export type DeleteProjectResponse = z.infer<typeof deleteProjectSchema>;

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<DeleteProjectResponse>(`/v1/projects/${id}`, {
        method: "DELETE",
        schema: deleteProjectSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    },
    onError: (error) => {
      notifyError(error, "We couldn't delete your project.");
    },
  });
}

export const projectEnvListSchema = z.array(projectEnvVarSchema);

export type ProjectEnvList = z.infer<typeof projectEnvListSchema>;

export function useProjectEnvVars(projectId: string) {
  return useQuery<ProjectEnvList>({
    queryKey: projectKeys.env(projectId),
    queryFn: () =>
      apiFetch<ProjectEnvList>(`/v1/projects/${projectId}/env`, {
        schema: projectEnvListSchema,
      }),
    enabled: Boolean(projectId),
  });
}

export function useSaveProjectEnvVars() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      env,
    }: {
      projectId: string;
      env: ProjectEnvVar[];
    }) =>
      apiFetch<ProjectEnvList>(`/v1/projects/${projectId}/env`, {
        method: "POST",
        json: { env },
        schema: projectEnvListSchema,
      }),
    onSuccess: (_, { projectId }) => {
      void queryClient.invalidateQueries({
        queryKey: projectKeys.env(projectId),
      });
      void queryClient.invalidateQueries({
        queryKey: projectKeys.detail(projectId),
      });
    },
    onError: (error) => {
      notifyError(error, "We couldn't save your environment variables.");
    },
  });
}

export const nameAvailabilitySchema = z.object({
  available: z.boolean(),
  url: z.string(),
  suggestion: z.string().nullable(),
});

export type NameAvailability = z.infer<typeof nameAvailabilitySchema>;

export function useCheckNameAvailability() {
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<NameAvailability>(
        `/v1/projects/name/available?name=${encodeURIComponent(name)}`,
        {
          schema: nameAvailabilitySchema,
        },
      ),
  });
}
