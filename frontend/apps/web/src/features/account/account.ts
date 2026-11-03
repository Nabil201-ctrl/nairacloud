import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"
import { sessionKeys } from "@/features/auth/session"

/** Account settings as the nairacloud API returns them. */
export const accountSettingsSchema = z.object({
  name: z.string(),
  email: z.string(),
})

export type AccountSettings = z.infer<typeof accountSettingsSchema>

export const generalSettingsFormSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(64, "Keep it under 64 characters"),
})

export type GeneralSettingsForm = z.infer<typeof generalSettingsFormSchema>

export const toGeneralSettingsForm = (settings: AccountSettings): GeneralSettingsForm => ({
  name: settings.name,
})

export const accountKeys = {
  settings: ["account", "settings"] as const,
}

export const accountSettingsQuery = () =>
  queryOptions({
    queryKey: accountKeys.settings,
    queryFn: () => apiFetch("/v1/users/me", { schema: accountSettingsSchema }),
  })

export function useAccountSettings() {
  return useQuery(accountSettingsQuery())
}

export function useUpdateAccountSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name }: GeneralSettingsForm) =>
      apiFetch("/v1/users/me", { method: "PATCH", json: { name }, schema: accountSettingsSchema }),
    onSuccess: (settings) => {
      queryClient.setQueryData(accountKeys.settings, settings)
      return queryClient.invalidateQueries({ queryKey: sessionKeys.viewer })
    },
  })
}

/** DELETE /v1/users/me — permanently delete the signed-in account. */
export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>("/v1/users/me", { method: "DELETE", schema: z.object({ message: z.string() }) }),
    onSuccess: () => {
      queryClient.clear()
      queryClient.setQueryData(sessionKeys.viewer, null)
    },
  })
}
