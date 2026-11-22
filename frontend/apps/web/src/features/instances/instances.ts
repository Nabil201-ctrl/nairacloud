import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch, ApiError } from "@/lib/api-client"
import { notifyError } from "@/lib/notify-error"

export const siteRouteSchema = z.object({
  label: z.string(),
  originPort: z.number(),
  hostname: z.string().nullable().default(""),
  url: z.string().nullable().default(""),
  sslipHostname: z.string().nullable().default(null),
  sslipUrl: z.string().nullable().default(null),
  customDomains: z.array(z.string()).nullable().default([]),
})

export type SiteRoute = z.infer<typeof siteRouteSchema>

/** nairacloud instance shape from GET /v1/instances and GET /v1/instances/:id */
export const instanceSchema = z.object({
  id: z.string(),
  userId: z.string().nullable().default(null),
  organizationId: z.string().nullable().default(null),
  nodeId: z.string().nullable().default(null),
  planId: z.string().nullable().default(null),
  hostname: z.string().nullable().default(null),
  ip: z.string().nullable().default(null),
  sshPort: z.number().nullable().default(null),
  actualSshPort: z.number().nullable().default(null),
  image: z.string().nullable().default(null),
  sshKeyId: z.string().nullable().default(null),
  status: z.string().nullable().default(null),
  lifecycleStatus: z.string().nullable().default(null),
  containerStatus: z.string().nullable().default(null),
  os: z.string().nullable().default(null),
  actualImage: z.string().nullable().default(null),
  authMethod: z.enum(["ssh-key", "password"]).nullable().default(null),
  rootPassword: z.string().nullable().default(null),
  providerRef: z.string().nullable().default(null),
  errorMessage: z.string().nullable().default(null),
  partnerBuild: z.boolean().nullable().optional().default(false),
  autoRenew: z.boolean().nullable().default(null),
  payAsYouGoEnabled: z.boolean().nullable().default(false),
  autoBackupEnabled: z.boolean().nullable().default(false),
  allocatedCpu: z.number().nullable().optional(),
  allocatedRamMb: z.number().nullable().optional(),
  allocatedStorageGb: z.number().nullable().optional(),
  createdAt: z.string().nullable().default(null),
  updatedAt: z.string().nullable().default(null),
  deletedAt: z.string().nullable().default(null),
  expiresAt: z.string().nullable().default(null),
  uptimeSeconds: z.number().nullable().default(null),
  portMappings: z.array(z.object({ hostPort: z.number(), containerPort: z.number() })).nullable().default([]),
  customDomains: z.array(z.string()).nullable().default([]),
  websiteUrl: z.string().nullable().default(null),
  webOriginPort: z.number().nullable().default(null),
  appUrl: z.string().nullable().default(null),
  routes: z.array(siteRouteSchema).nullable().default([]),
  usage: z
    .object({
      cpu: z.number(),
      ram: z.number(),
      disk: z.number(),
      bandwidth: z.number().nullable().default(null),
    })
    .nullable()
    .optional(),
  installedApp: z
    .object({
      slug: z.string(),
      name: z.string().nullable().default(null),
      installId: z.string().nullable().default(null),
      routeLabel: z.string().nullable().default(null),
      originPort: z.number().nullable().default(null),
      installedAt: z.string().nullable().default(null),
    })
    .nullable()
    .optional(),
  quarantine: z
    .object({
      active: z.boolean().nullable().default(false),
      reason: z.string().nullable().default(null),
      quarantinedAt: z.string().nullable().default(null),
      appealDeadline: z.string().nullable().default(null),
      source: z.string().nullable().default(null),
    })
    .nullable()
    .optional(),
  plan: z
    .object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      cpu: z.number(),
      ramMb: z.number(),
      storageGb: z.number(),
      priceNgn: z.number(),
      status: z.string(),
      sortOrder: z.number().nullable(),
      dedicated: z.boolean().nullable().optional(),
      allocationMode: z.enum(["automatic", "manual"]).nullable().optional(),
    })
    .nullable()
    .optional(),
  node: z
    .object({
      id: z.string().nullable().default(null),
      name: z.string().nullable().default(null),
      provider: z.string().nullable().default(null),
      region: z.string().nullable().default(null),
      ip: z.string().nullable().default(null),
      ipv6: z.string().nullable().default(null),
      agentUrl: z.string().nullable().default(null),
    })
    .nullable()
    .optional(),
  subscription: z
    .object({
      id: z.string(),
      userId: z.string(),
      instanceId: z.string(),
      planId: z.string(),
      status: z.string(),
      nextBillingDate: z.string().nullable().default(null),
      graceEndsAt: z.string().nullable().default(null),
      cancelledAt: z.string().nullable().default(null),
      createdAt: z.string(),
      updatedAt: z.string(),
    })
    .nullable()
    .optional(),
})

export type Instance = z.infer<typeof instanceSchema>

export const instanceListSchema = z.object({
  items: z.array(instanceSchema),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
})

export type InstanceList = z.infer<typeof instanceListSchema>

export const instanceKeys = {
  all: ["instances"] as const,
  list: () => [...instanceKeys.all, "list"] as const,
  detail: (id: string) => [...instanceKeys.all, "detail", id] as const,
}

const TRANSITIONAL_STATUSES = new Set([
  "CREATING",
  "PROVISIONING",
  "BOOTING",
  "REBUILDING",
  "RESTARTING",
  "DELETING",
  "WAITLISTED",
])

function isTransitionalStatus(status?: string | null) {
  return Boolean(status && TRANSITIONAL_STATUSES.has(status.toUpperCase()))
}

export const instanceListQuery = () =>
  queryOptions({
    queryKey: instanceKeys.list(),
    queryFn: () => apiFetch<InstanceList>("/v1/instances", { schema: instanceListSchema }),
    staleTime: 30_000,
    refetchInterval: (q) => {
      const rows = q.state.data?.items
      if (rows?.some((i) => isTransitionalStatus(i.status))) return 3000
      return false
    },
  })

export function useInstances() {
  return useQuery(instanceListQuery())
}

export const instanceDetailQuery = (id: string) =>
  queryOptions({
    queryKey: instanceKeys.detail(id),
    queryFn: () => apiFetch<Instance>(`/v1/instances/${id}`, { schema: instanceSchema }),
    enabled: Boolean(id),
    refetchInterval: (q) => (isTransitionalStatus(q.state.data?.status) ? 3000 : false),
  })

export function useInstance(id: string) {
  return useQuery(instanceDetailQuery(id))
}

export const createInstanceSchema = z.object({
  planId: z.string(),
  hostname: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9]([a-z0-9-]{0,30}[a-z0-9])?$/, "hostname must be lowercase alphanumeric and dashes"),
  image: z.enum(["ubuntu-22.04", "ubuntu-24.04", "debian-12", "almalinux-9", "wordpress"]).default("ubuntu-24.04"),
  imageType: z.enum(["os", "app"]).default("os"),
  region: z.string().min(1),
  authMethod: z.enum(["ssh-key", "password"]).default("ssh-key"),
  rootPassword: z.string().min(8).max(128).optional(),
  sshKeyId: z.string().optional(),
  payWith: z.literal("checkout").default("checkout"),
  /** Customer accepted that capacity is short and wants to pay now + queue. */
  queueIfUnavailable: z.boolean().optional(),
})

export type CreateInstanceInput = z.infer<typeof createInstanceSchema>

export const capacityCheckSchema = z.object({
  available: z.boolean(),
  reason: z.string().nullable().optional(),
  message: z.string(),
})

export type CapacityCheck = z.infer<typeof capacityCheckSchema>

/** Pre-flight: does the fleet have room for this plan right now? */
export function useCheckCapacity() {
  return useMutation({
    mutationFn: ({ planId, image }: { planId: string; image?: string }) =>
      apiFetch<CapacityCheck>(
        `/v1/instances/capacity/check?planId=${encodeURIComponent(planId)}${
          image ? `&image=${encodeURIComponent(image)}` : ""
        }`,
        { schema: capacityCheckSchema },
      ),
  })
}

export const createInstanceResponseSchema = z.object({
  // Creation responses vary slightly while an instance is queued (for
  // example, node and runtime fields are not populated yet). The detail
  // endpoint remains strict once the instance exists.
  instance: z.any(),
  next: z.object({
    action: z.string(),
    message: z.string(),
    instanceId: z.string().optional(),
  }),
})

export type CreateInstanceResponse = z.infer<typeof createInstanceResponseSchema>

export function useCreateInstance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateInstanceInput) =>
      apiFetch<CreateInstanceResponse>("/v1/instances", {
        method: "POST",
        json: input,
        schema: createInstanceResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
    },
    onError: (error) => {
      // Capacity shortage is handled inline by the create page so it can offer
      // "pay now and queue" vs "wait". Don't fire a generic error toast too.
      if (error instanceof ApiError && error.code === "CAPACITY_UNAVAILABLE") return
      notifyError(error, "We couldn't create your instance.")
    },
  })
}

export const instanceActionSchema = z.object({
  action: z.enum(["START", "STOP", "REBOOT", "REBUILD"]),
  image: z.string().optional(),
})

export type InstanceActionInput = z.infer<typeof instanceActionSchema>

export const instanceActionResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export type InstanceActionResponse = z.infer<typeof instanceActionResponseSchema>

export function useInstanceAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: InstanceActionInput }) =>
      apiFetch<InstanceActionResponse>(`/v1/instances/${id}/action`, {
        method: "POST",
        json: action,
        schema: instanceActionResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const instanceStartResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export function useInstanceStart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string; id: string }>(`/v1/instances/${id}/start`, {
        method: "POST",
        schema: instanceStartResponseSchema,
      }),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const instanceStopResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export function useInstanceStop() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string; id: string }>(`/v1/instances/${id}/stop`, {
        method: "POST",
        schema: instanceStopResponseSchema,
      }),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const instanceRestartResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export function useInstanceRestart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string; id: string }>(`/v1/instances/${id}/restart`, {
        method: "POST",
        schema: instanceRestartResponseSchema,
      }),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const instanceDeleteResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export function useDeleteInstance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string; id: string }>(`/v1/instances/${id}`, {
        method: "DELETE",
        schema: instanceDeleteResponseSchema,
      }),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const instanceUpdateSchema = z.object({
  hostname: z.string().optional(),
  autoRenew: z.boolean().optional(),
})

export type InstanceUpdateInput = z.infer<typeof instanceUpdateSchema>

export const instanceUpdateResponseSchema = z.object({
  message: z.string(),
  instance: instanceSchema,
})

export function useUpdateInstance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & InstanceUpdateInput) =>
      apiFetch<{ message: string; instance: Instance }>(`/v1/instances/${id}`, {
        method: "PATCH",
        json: input,
        schema: instanceUpdateResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const consoleTokenSchema = z.object({
  token: z.string(),
  expiresIn: z.number(),
  namespace: z.string(),
})

export type ConsoleToken = z.infer<typeof consoleTokenSchema>

export function useConsoleToken() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<ConsoleToken>(`/v1/instances/${id}/console-token`, {
        schema: consoleTokenSchema,
      }),
  })
}

export const paymentStatusSchema = z.object({
  instanceStatus: z.string(),
  paymentStatus: z.string(),
  verified: z.boolean(),
  provisioned: z.boolean(),
})

export type PaymentStatus = z.infer<typeof paymentStatusSchema>

export function useInstancePaymentStatus() {
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<PaymentStatus>(`/v1/instances/${id}/payment-status`, {
        schema: paymentStatusSchema,
      }),
  })
}

export const verifyPaymentSchema = z.object({
  status: z.string(),
  message: z.string().optional(),
})

export type VerifyPaymentResponse = z.infer<typeof verifyPaymentSchema>

export function useVerifyInstancePayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<VerifyPaymentResponse>(`/v1/instances/${id}/verify-payment`, {
        method: "POST",
        schema: verifyPaymentSchema,
      }),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const rebuildSchema = z.object({
  image: z.string(),
  authMethod: z.enum(["ssh-key", "password"]).optional(),
  rootPassword: z.string().optional(),
  sshKeyId: z.string().optional(),
})

export type RebuildInput = z.infer<typeof rebuildSchema>

export const rebuildResponseSchema = z.object({
  message: z.string(),
  id: z.string(),
})

export function useRebuildInstance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & RebuildInput) =>
      apiFetch<{ message: string; id: string }>(`/v1/instances/${id}/rebuild`, {
        method: "POST",
        json: data,
        schema: rebuildResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.all })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const instanceHealthSchema = z.object({
  instanceId: z.string(),
  status: z.string(),
  running: z.boolean().optional().default(false),
  dockerAvailable: z.boolean().optional().default(false),
  runningServices: z.number().optional().default(0),
  totalServices: z.number().optional().default(0),
  message: z.string().nullable().optional().default(null),
  checkedAt: z.number().nullable().optional().default(null),
  services: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
    }),
  ),
})

export type InstanceHealth = z.infer<typeof instanceHealthSchema>

export const instanceHealthQuery = (id: string) =>
  queryOptions({
    queryKey: [...instanceKeys.detail(id), "health"] as const,
    queryFn: () => apiFetch<InstanceHealth>(`/v1/instances/${id}/health`, { schema: instanceHealthSchema }),
    enabled: Boolean(id),
    refetchInterval: 15_000,
  })

export function useInstanceHealth(id: string) {
  return useQuery(instanceHealthQuery(id))
}

export const fleetHealthSchema = z.object({
  instances: z.array(instanceHealthSchema),
})

export type FleetHealth = z.infer<typeof fleetHealthSchema>

export const fleetHealthQuery = () =>
  queryOptions({
    queryKey: [...instanceKeys.all, "health"] as const,
    queryFn: () => apiFetch<FleetHealth>("/v1/instances/health", { schema: fleetHealthSchema }),
    refetchInterval: 30_000,
  })

export function useFleetHealth() {
  return useQuery(fleetHealthQuery())
}

export const metricsPointSchema = z.object({
  id: z.string().nullable().default(null),
  instanceId: z.string().nullable().default(null),
  cpuPct: z.number().nullable().default(0),
  ramMb: z.number().nullable().default(0),
  diskGb: z.number().nullable().default(0),
  networkMb: z.number().nullable().default(0),
  timestamp: z.string().nullable().default(""),
})

export type MetricsPoint = z.infer<typeof metricsPointSchema>

export const metricsResponseSchema = z.object({
  range: z.string(),
  points: z.array(metricsPointSchema),
})

export type MetricsResponse = z.infer<typeof metricsResponseSchema>

export const instanceMetricsQuery = (id: string, range: string) =>
  queryOptions({
    queryKey: [...instanceKeys.detail(id), "metrics", range] as const,
    queryFn: () =>
      apiFetch<MetricsResponse>(`/v1/instances/${id}/metrics?range=${range}`, { schema: metricsResponseSchema }),
    enabled: Boolean(id),
    refetchInterval: 15_000,
  })

export function useInstanceMetrics(id: string, range: string) {
  return useQuery(instanceMetricsQuery(id, range))
}

export const portPublishSchema = z.object({
  containerPort: z.number(),
  protocol: z.enum(["tcp", "udp"]).default("tcp"),
})

export type PortPublishInput = z.infer<typeof portPublishSchema>

export const portPublishResponseSchema = z.object({
  hostPort: z.number(),
  containerPort: z.number(),
  publicUrl: z.string().nullable().optional(),
})

export type PortPublishResponse = z.infer<typeof portPublishResponseSchema>

export function usePublishPort() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & PortPublishInput) =>
      apiFetch<PortPublishResponse>(`/v1/instances/${id}/ports`, {
        method: "POST",
        json: input,
        schema: portPublishResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const portRemoveResponseSchema = z.object({
  ok: z.boolean(),
})

export function useRemovePort() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, hostPort }: { id: string; hostPort: number }) =>
      apiFetch<{ ok: boolean }>(`/v1/instances/${id}/ports/${hostPort}`, {
        method: "DELETE",
        schema: portRemoveResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const attachDomainSchema = z.object({
  domain: z.string(),
  routeLabel: z.string().optional(),
})

export type AttachDomainInput = z.infer<typeof attachDomainSchema>

export const attachDomainResponseSchema = z.object({
  ok: z.boolean(),
  domain: z.string(),
  websiteUrl: z.string().nullable(),
  routeLabel: z.string().optional(),
})

export type AttachDomainResponse = z.infer<typeof attachDomainResponseSchema>

export function useAttachDomain() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, domain, routeLabel }: { id: string; domain: string; routeLabel?: string }) =>
      apiFetch<AttachDomainResponse>(`/v1/instances/${id}/domains`, {
        method: "POST",
        json: { domain, ...(routeLabel ? { routeLabel } : {}) },
        schema: attachDomainResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const removeDomainResponseSchema = z.object({
  ok: z.boolean(),
  customDomains: z.array(z.string()),
})

export function useRemoveDomain() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, domain }: { id: string; domain: string }) =>
      apiFetch<{ ok: boolean; customDomains: string[] }>(`/v1/instances/${id}/domains/${domain}`, {
        method: "DELETE",
        schema: removeDomainResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const MAX_DOMAINS_PER_INSTANCE = 3;

export const domainRequestResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  instanceId: z.string(),
  hostname: z.string(),
  requestedDomains: z.array(z.string()),
  amount: z.number().int().min(1).max(10).default(1),
  reason: z.string().nullable(),
  status: z.enum(["pending", "approved", "rejected"]),
  reviewedBy: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewNote: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type DomainRequest = z.infer<typeof domainRequestResponseSchema>;

export function useDomainRequest(instanceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ domain, amount }: { domain: string; amount?: number }) =>
      apiFetch<DomainRequest>(`/v1/instances/${instanceId}/domain-request`, {
        method: "POST",
        json: { domain, amount },
        schema: domainRequestResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(instanceId) })
    },
  })
}

export function useDomainRequestsList(status?: string) {
  return useQuery<{ items: DomainRequest[]; meta: { total: number } }>({
    queryKey: ["domain-requests", status],
    queryFn: () =>
      apiFetch<{ items: DomainRequest[]; meta: { total: number } }>(
        `/v1/admin/domain-requests?status=${encodeURIComponent(status ?? "pending")}`,
        { schema: z.object({ items: z.array(domainRequestResponseSchema), meta: z.any() }) },
      ),
    enabled: false,
  })
}

export function useApproveDomainRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      apiFetch<DomainRequest>(`/v1/admin/domain-requests/${id}/approve`, {
        method: "POST",
        json: { note },
        schema: domainRequestResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["domain-requests"] })
    },
  })
}

export function useRejectDomainRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      apiFetch<DomainRequest>(`/v1/admin/domain-requests/${id}/reject`, {
        method: "POST",
        json: { note },
        schema: domainRequestResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["domain-requests"] })
    },
  })
}

export const routesResponseSchema = z.object({
  ok: z.boolean(),
  routes: z.array(siteRouteSchema),
  webOriginPort: z.number().nullable().optional(),
  websiteUrl: z.string().nullable().optional(),
})

export function useCreateRoute() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, label, originPort }: { id: string; label: string; originPort: number }) =>
      apiFetch<z.infer<typeof routesResponseSchema>>(`/v1/instances/${id}/routes`, {
        method: "POST",
        json: { label, originPort },
        schema: routesResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export function useUpdateRoute() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, label, originPort }: { id: string; label: string; originPort: number }) =>
      apiFetch<z.infer<typeof routesResponseSchema>>(`/v1/instances/${id}/routes/${encodeURIComponent(label)}`, {
        method: "PATCH",
        json: { originPort },
        schema: routesResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export function useDeleteRoute() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, label }: { id: string; label: string }) =>
      apiFetch<z.infer<typeof routesResponseSchema>>(`/v1/instances/${id}/routes/${encodeURIComponent(label)}`, {
        method: "DELETE",
        schema: routesResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const webOriginSchema = z.object({
  originPort: z.number(),
})

export type WebOriginInput = z.infer<typeof webOriginSchema>

export const webOriginResponseSchema = z.object({
  ok: z.boolean(),
  webOriginPort: z.number(),
  websiteUrl: z.string().nullable(),
})

export type WebOriginResponse = z.infer<typeof webOriginResponseSchema>

export function useSetWebOrigin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, originPort }: { id: string; originPort: number }) =>
      apiFetch<WebOriginResponse>(`/v1/instances/${id}/web-origin`, {
        method: "PATCH",
        json: { originPort },
        schema: webOriginResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(id) })
    },
  })
}

export const recoveryStartSchema = z.object({
  email: z.string().email(),
  answer: z.string(),
})

export type RecoveryStartInput = z.infer<typeof recoveryStartSchema>

export const recoveryStartResponseSchema = z.object({
  ok: z.boolean(),
})

export function useRecoveryStart() {
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & RecoveryStartInput) =>
      apiFetch<{ ok: boolean }>(`/v1/instances/${id}/recovery/start`, {
        method: "POST",
        json: input,
        schema: recoveryStartResponseSchema,
      }),
  })
}

export const recoveryVerifySchema = z.object({
  otp: z.string(),
  answer: z.string(),
})

export type RecoveryVerifyInput = z.infer<typeof recoveryVerifySchema>

export const recoveryVerifyResponseSchema = z.object({
  ok: z.boolean(),
})

export function useRecoveryVerify() {
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & RecoveryVerifyInput) =>
      apiFetch<{ ok: boolean }>(`/v1/instances/${id}/recovery/verify`, {
        method: "POST",
        json: input,
        schema: recoveryVerifyResponseSchema,
      }),
  })
}

export const passwordResetAllSchema = z.object({
  ok: z.boolean(),
  count: z.number(),
})

export function usePasswordResetAll() {
  return useMutation({
    mutationFn: () => apiFetch<z.infer<typeof passwordResetAllSchema>>("/v1/instances/password-reset-all", { method: "POST", schema: passwordResetAllSchema }),
  })
}

export const restartAllResponseSchema = z.object({
  ok: z.boolean(),
})

export function useRestartAll() {
  return useMutation({
    mutationFn: () => apiFetch<{ ok: boolean }>("/v1/instances/restart-all", { method: "POST", schema: restartAllResponseSchema }),
  })
}

export const backupSchema = z.object({
  id: z.string(),
  instanceId: z.string(),
  hostname: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  status: z.string(),
  trigger: z.string().nullable().optional(),
  bytes: z.number().nullable().optional(),
  sha256: z.string().nullable().optional(),
  nodeIdAtBackup: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  createdAt: z.string().nullable().optional(),
  startedAt: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
  downloadName: z.string().nullable().optional(),
})

export type Backup = z.infer<typeof backupSchema>

export const backupListSchema = z.array(backupSchema)

export function useInstanceBackups(instanceId: string) {
  return useQuery<Backup[]>({
    queryKey: ["instances", instanceId, "backups"],
    queryFn: () =>
      apiFetch(`/v1/instances/${instanceId}/backups`, { schema: backupListSchema }),
    enabled: Boolean(instanceId),
    refetchInterval: (q) => {
      const rows = q.state.data
      if (rows?.some((b) => ["PENDING", "RUNNING", "UPLOADING"].includes(b.status))) return 3000
      return false
    },
  })
}

export function useCreateBackup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (instanceId: string) =>
      apiFetch(`/v1/instances/${instanceId}/backups`, {
        method: "POST",
        schema: backupSchema,
      }),
    onSuccess: (row) => {
      void queryClient.invalidateQueries({ queryKey: ["instances", row.instanceId, "backups"] })
    },
  })
}

export function useDeleteBackup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ instanceId, backupId }: { instanceId: string; backupId: string }) =>
      apiFetch(`/v1/instances/${instanceId}/backups/${backupId}`, {
        method: "DELETE",
        schema: z.object({ ok: z.boolean() }),
      }),
    onSuccess: (_data, { instanceId }) => {
      void queryClient.invalidateQueries({ queryKey: ["instances", instanceId, "backups"] })
    },
  })
}

export function useRestoreBackup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ instanceId, backupId }: { instanceId: string; backupId: string }) =>
      apiFetch(`/v1/instances/${instanceId}/backups/${backupId}/restore`, {
        method: "POST",
        schema: z.object({
          message: z.string(),
          id: z.string(),
          instanceId: z.string(),
        }),
      }),
    onSuccess: (_data, { instanceId }) => {
      queryClient.setQueryData<Instance>(instanceKeys.detail(instanceId), (prev) =>
        prev ? { ...prev, status: "REBUILDING" } : prev,
      )
      void queryClient.invalidateQueries({ queryKey: ["instances", instanceId, "backups"] })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(instanceId) })
      void queryClient.invalidateQueries({ queryKey: instanceKeys.list() })
    },
  })
}

export const payAsYouGoResponseSchema = z.object({
  instanceId: z.string(),
  payAsYouGoEnabled: z.boolean(),
  allocatedCpu: z.number().nullable().optional(),
  allocatedRamMb: z.number().nullable().optional(),
  rates: z
    .object({
      perExtraCpuNgn: z.number(),
      perExtraRamGbNgn: z.number(),
      perTrafficGbNgn: z.number(),
      includedTrafficGb: z.number(),
    })
    .optional(),
  updatedAt: z.string().nullable().optional(),
})

export function useSetPayAsYouGo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ instanceId, enabled }: { instanceId: string; enabled: boolean }) =>
      apiFetch(`/v1/instances/${instanceId}/pay-as-you-go`, {
        method: "POST",
        json: { enabled },
        schema: payAsYouGoResponseSchema,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<Instance>(instanceKeys.detail(data.instanceId), (prev) =>
        prev
          ? {
              ...prev,
              payAsYouGoEnabled: data.payAsYouGoEnabled,
              allocatedCpu: data.allocatedCpu ?? prev.allocatedCpu,
              allocatedRamMb: data.allocatedRamMb ?? prev.allocatedRamMb,
            }
          : prev,
      )
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(data.instanceId) })
      void queryClient.invalidateQueries({ queryKey: ["usage"] })
    },
  })
}

export const autoBackupResponseSchema = z.object({
  instanceId: z.string(),
  autoBackupEnabled: z.boolean(),
  priceNgn: z.number().optional(),
  retain: z.number().optional(),
  updatedAt: z.string().nullable().optional(),
})

export function useSetAutoBackup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ instanceId, enabled }: { instanceId: string; enabled: boolean }) =>
      apiFetch(`/v1/instances/${instanceId}/backups/auto`, {
        method: "POST",
        json: { enabled },
        schema: autoBackupResponseSchema,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData<Instance>(instanceKeys.detail(data.instanceId), (prev) =>
        prev ? { ...prev, autoBackupEnabled: data.autoBackupEnabled } : prev,
      )
      void queryClient.invalidateQueries({ queryKey: instanceKeys.detail(data.instanceId) })
      void queryClient.invalidateQueries({ queryKey: ["usage"] })
    },
  })
}

export const publishedPortSchema = z.object({
  instanceId: z.string(),
  instanceHostname: z.string(),
  nodeId: z.string(),
  nodeIp: z.string().nullable(),
  portMappings: z.array(z.object({
    hostPort: z.number(),
    containerPort: z.number(),
  })),
})

export type PublishedPort = z.infer<typeof publishedPortSchema>

export function usePublishedPorts() {
  return useQuery<PublishedPort[]>({
    queryKey: ["published-ports"],
    queryFn: () =>
      apiFetch<PublishedPort[]>("/v1/instances/ports", {
        schema: z.array(publishedPortSchema),
      }),
    refetchInterval: 30_000,
  })
}
