import { queryOptions, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { apiFetch } from "@/lib/api-client"

/**
 * Customer-safe settings served by `GET /v1/settings/public`.
 *
 * The provisioning notice is the launch gate: while it is enabled, every
 * customer page shows the notice and new-instance actions are disabled. Admins
 * can edit the copy or remove the notice from Admin → Global Settings.
 */
export const defaultProvisioningNotice = {
  provisioningNoticeEnabled: false,
  provisioningNoticeTitle: "Infrastructure is being prepared",
  provisioningNoticeMessage: "We'll notify you when instance provisioning opens.",
  provisioningNoticeDeadline: "",
  dashboardPageAccess: {} as Record<string, boolean>,
  dashboardActionAccess: {} as Record<string, boolean>,
} as const

export const publicSettingsSchema = z.object({
  provisioningNoticeEnabled: z.boolean().default(false),
  provisioningNoticeTitle: z.string().default(defaultProvisioningNotice.provisioningNoticeTitle),
  provisioningNoticeMessage: z.string().default(defaultProvisioningNotice.provisioningNoticeMessage),
  provisioningNoticeDeadline: z.string().default(defaultProvisioningNotice.provisioningNoticeDeadline),
  dashboardPageAccess: z.record(z.string(), z.boolean()).default({}),
  dashboardActionAccess: z.record(z.string(), z.boolean()).default({}),
})

export type PublicSettings = z.infer<typeof publicSettingsSchema>

export const publicSettingsKeys = {
  all: ["settings", "public"] as const,
}

export const publicSettingsQuery = () =>
  queryOptions({
    queryKey: publicSettingsKeys.all,
    queryFn: async (): Promise<PublicSettings> => {
      try {
        return await apiFetch<PublicSettings>("/v1/settings/public", {
          schema: publicSettingsSchema,
        })
      } catch {
        // Do not flash a launch notice while public settings are unavailable.
        // The API remains authoritative for whether provisioning is actually paused.
        return { ...defaultProvisioningNotice }
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })

export function usePublicSettings() {
  return useQuery(publicSettingsQuery())
}

export function useDashboardAccess() {
  const query = usePublicSettings()
  const settings = query.data ?? defaultProvisioningNotice
  return {
    ...query,
    pageEnabled: (id: string) => settings.dashboardPageAccess[id] !== false,
    actionEnabled: (id: string) => settings.dashboardActionAccess[id] !== false,
  }
}

/**
 * The provisioning gate as the UI needs it: whether new-instance actions are
 * paused, and the notice copy to render (empty strings hide that line).
 */
export function useProvisioningNotice() {
  const query = usePublicSettings()
  const settings = query.data ?? defaultProvisioningNotice
  const title = settings.provisioningNoticeTitle.trim()
  const message = settings.provisioningNoticeMessage.trim()
  const deadline = settings.provisioningNoticeDeadline.trim()

  return {
    ...query,
    settings,
    paused: settings.provisioningNoticeEnabled,
    title,
    message,
    deadline,
    show: query.isSuccess && !query.isPending && settings.provisioningNoticeEnabled && Boolean(title || message),
  }
}

export const provisioningPausedMessage = "Instance provisioning is paused while we prepare infrastructure."
