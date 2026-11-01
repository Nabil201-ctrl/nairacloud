import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

export const supportMessageSchema = z.object({
  id: z.string(),
  ticketId: z.string(),
  authorId: z.string(),
  body: z.string(),
  createdAt: z.string(),
})

export type SupportMessage = z.infer<typeof supportMessageSchema>

export const supportTicketSchema = z.object({
  id: z.string(),
  userId: z.string(),
  category: z.string(),
  subject: z.string(),
  body: z.string().nullable(),
  status: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  messages: z.array(supportMessageSchema).nullable(),
})

export type SupportTicket = z.infer<typeof supportTicketSchema>

export const supportTicketListSchema = z.object({
  items: z.array(supportTicketSchema),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
})

export type SupportTicketList = z.infer<typeof supportTicketListSchema>

export const supportTicketKeys = {
  all: ["support"] as const,
  list: () => [...supportTicketKeys.all, "list"] as const,
  detail: (id: string) => [...supportTicketKeys.all, "detail", id] as const,
}

export const supportTicketsQuery = () =>
  queryOptions({
    queryKey: supportTicketKeys.list(),
    queryFn: () => apiFetch<SupportTicketList>("/v1/support", { schema: supportTicketListSchema }),
    staleTime: 60_000,
  })

export function useSupportTickets() {
  return useQuery(supportTicketsQuery())
}

export const supportTicketQuery = (id: string) =>
  queryOptions({
    queryKey: supportTicketKeys.detail(id),
    queryFn: () => apiFetch<SupportTicket>(`/v1/support/${id}`, { schema: supportTicketSchema }),
    enabled: Boolean(id),
  })

export function useSupportTicket(id: string) {
  return useQuery(supportTicketQuery(id))
}

export const createTicketSchema = z.object({
  category: z.enum(["billing", "technical", "network", "abuse", "account"]),
  subject: z.string().min(1),
  body: z.string().min(1),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
})

export type CreateTicketInput = z.infer<typeof createTicketSchema>

export const createTicketResponseSchema = supportTicketSchema

export function useCreateTicket() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateTicketInput) =>
      apiFetch<SupportTicket>("/v1/support", {
        method: "POST",
        json: input,
        schema: createTicketResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.all })
    },
  })
}

export const replyTicketSchema = z.object({
  message: z.string().min(1),
})

export type ReplyTicketInput = z.infer<typeof replyTicketSchema>

export const replyTicketResponseSchema = supportMessageSchema

export function useReplyTicket() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) =>
      apiFetch<SupportMessage>(`/v1/support/${id}/reply`, {
        method: "POST",
        json: { message },
        schema: replyTicketResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.all })
    },
  })
}

export const addMessageSchema = z.object({
  body: z.string().min(1),
})

export type AddMessageInput = z.infer<typeof addMessageSchema>

export const addMessageResponseSchema = supportMessageSchema

export function useAddMessage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) =>
      apiFetch<SupportMessage>(`/v1/support/${id}/messages`, {
        method: "POST",
        json: { body },
        schema: addMessageResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.detail(id) })
    },
  })
}

export const updateTicketSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved", "closed"]),
})

export type UpdateTicketInput = z.infer<typeof updateTicketSchema>

export const updateTicketResponseSchema = supportTicketSchema

export function useUpdateTicket() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & UpdateTicketInput) =>
      apiFetch<SupportTicket>(`/v1/support/${id}`, {
        method: "PATCH",
        json: input,
        schema: updateTicketResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.all })
    },
  })
}

export const assignTicketSchema = z.object({
  assigneeId: z.string(),
})

export type AssignTicketInput = z.infer<typeof assignTicketSchema>

export const assignTicketResponseSchema = z.object({
  id: z.string(),
  assigneeId: z.string(),
})

export function useAssignTicket() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, assigneeId }: { id: string; assigneeId: string }) =>
      apiFetch<{ id: string; assigneeId: string }>(`/v1/support/${id}/assign`, {
        method: "POST",
        json: { assigneeId },
        schema: assignTicketResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: supportTicketKeys.all })
    },
  })
}

export const slaStatsSchema = z.object({
  totalTickets: z.number(),
  openTickets: z.number(),
  resolvedTickets: z.number(),
  avgResponseTimeMinutes: z.number(),
})

export type SlaStats = z.infer<typeof slaStatsSchema>

export const slaStatsQuery = () =>
  queryOptions({
    queryKey: ["support", "sla"] as const,
    queryFn: () => apiFetch<SlaStats>("/v1/support/sla/stats", { schema: slaStatsSchema }),
    staleTime: 60_000,
  })

export function useSlaStats() {
  return useQuery(slaStatsQuery())
}

/** Support chat */
export const supportChatSchema = z.object({
  message: z.string().min(1),
})

export type SupportChatInput = z.infer<typeof supportChatSchema>

export const supportChatResponseSchema = z.object({
  reply: z.string(),
})

export type SupportChatResponse = z.infer<typeof supportChatResponseSchema>

export function useSupportChat() {
  return useMutation({
    mutationFn: (input: SupportChatInput) =>
      apiFetch<SupportChatResponse>("/v1/support/chat", {
        method: "POST",
        json: input,
        schema: supportChatResponseSchema,
      }),
  })
}

/** Support macros */
export const supportMacroSchema = z.object({
  id: z.string(),
  name: z.string(),
  body: z.string(),
  category: z.string(),
})

export type SupportMacro = z.infer<typeof supportMacroSchema>

export const supportMacroListSchema = z.array(supportMacroSchema)

export type SupportMacroList = z.infer<typeof supportMacroListSchema>

export const supportMacroKeys = {
  all: ["support", "macros"] as const,
  list: () => [...supportMacroKeys.all, "list"] as const,
}

export const supportMacrosQuery = () =>
  queryOptions({
    queryKey: supportMacroKeys.list(),
    queryFn: () => apiFetch<SupportMacroList>("/v1/support/macros", { schema: supportMacroListSchema }),
    staleTime: 60_000,
  })

export function useSupportMacros() {
  return useQuery(supportMacrosQuery())
}

export const supportMacroDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  body: z.string(),
  category: z.string(),
})

export type SupportMacroDetail = z.infer<typeof supportMacroDetailSchema>

export const supportMacroQuery = (id: string) =>
  queryOptions({
    queryKey: [...supportMacroKeys.list(), id] as const,
    queryFn: () => apiFetch<SupportMacroDetail>(`/v1/support/macros/${id}`, { schema: supportMacroDetailSchema }),
    enabled: Boolean(id),
  })

export function useSupportMacro(id: string) {
  return useQuery(supportMacroQuery(id))
}

export const supportMacroUpdateSchema = z.object({
  name: z.string().optional(),
  body: z.string().optional(),
  category: z.string().optional(),
})

export type SupportMacroUpdateInput = z.infer<typeof supportMacroUpdateSchema>

export const supportMacroUpdateResponseSchema = supportMacroSchema

export function useUpdateSupportMacro() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string } & SupportMacroUpdateInput) =>
      apiFetch<SupportMacro>(`/v1/support/macros/${id}`, {
        method: "PATCH",
        json: input,
        schema: supportMacroUpdateResponseSchema,
      }),
    onSuccess: (_, { id }) => {
      void queryClient.invalidateQueries({ queryKey: supportMacroKeys.all })
      void queryClient.invalidateQueries({ queryKey: [...supportMacroKeys.list(), id] })
    },
  })
}

export const supportMacroDeleteResponseSchema = z.object({
  message: z.string(),
})

export function useDeleteSupportMacro() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ message: string }>(`/v1/support/macros/${id}`, {
        method: "DELETE",
        schema: supportMacroDeleteResponseSchema,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: supportMacroKeys.all })
    },
  })
}
