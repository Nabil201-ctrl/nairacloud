import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { z } from "zod"

import { ApiError, apiFetch } from "@/lib/api-client"

/**
 * Authentication is owned by the nairacloud backend (nc_access / nc_refresh cookies). The frontend
 * reads who is signed in via /v1/auth/me and calls sign-in / sign-out / sign-up against /v1/auth/*.
 */
export const viewerSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  image: z.string().nullable(),
})

export type Viewer = z.infer<typeof viewerSchema>

export const sessionKeys = {
  viewer: ["session", "viewer"] as const,
}

/** The signed-in user, or null when signed out (401). */
export const viewerQuery = () =>
  queryOptions({
    queryKey: sessionKeys.viewer,
    queryFn: async () => {
      try {
        return await apiFetch("/v1/auth/me", { schema: viewerSchema })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => !(error instanceof ApiError && error.status === 401) && failureCount < 1,
  })

export function useViewer() {
  return useQuery(viewerQuery())
}

export type SignInInput = { email: string; password: string }

export function useSignIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SignInInput) => apiFetch("/v1/auth/login", { method: "POST", json: input, schema: viewerSchema }),
    onSuccess: (viewer) => queryClient.setQueryData(sessionKeys.viewer, viewer),
  })
}

export function useSignOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch("/v1/auth/logout", { method: "POST", schema: z.null() }),
    onSuccess: () => {
      queryClient.clear()
      queryClient.setQueryData(sessionKeys.viewer, null)
    },
  })
}

/**
 * Google OAuth uses a server-side redirect flow: the frontend sends the user to
 * GET /v1/auth/google/login, Google redirects back to /v1/auth/google/callback,
 * which sets the session cookies and returns to the frontend.
 */
export function useGoogleSignIn() {
  const router = useRouter()
  return {
    signInWithGoogle: () => {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? ""
      const callbackUrl = encodeURIComponent(
        `${typeof window !== "undefined" ? window.location.origin : ""}/login?provider=google`
      )
      window.location.assign(`${apiUrl}/v1/auth/google/login?next=${callbackUrl}`)
    },
  }
}

/** POST /v1/auth/signup — create account and send 6-digit email OTP */
export const legalAcceptanceSchema = z.object({
  documentType: z.string(),
  version: z.string(),
})

export type LegalAcceptance = z.infer<typeof legalAcceptanceSchema>

export const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  referralCode: z.string().optional(),
  legalAcceptances: z.array(legalAcceptanceSchema).min(1),
})

export type SignupInput = z.infer<typeof signupSchema>

export function useSignUp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SignupInput) => apiFetch("/v1/auth/signup", { method: "POST", json: input, schema: viewerSchema }),
    onSuccess: (viewer) => queryClient.setQueryData(sessionKeys.viewer, viewer),
  })
}

/** POST /v1/auth/forgot-password — send password reset OTP to email */
export const forgotPasswordSchema = z.object({
  email: z.string().email(),
})

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

export const forgotPasswordResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
})

export type ForgotPasswordResponse = z.infer<typeof forgotPasswordResponseSchema>

export function useForgotPassword() {
  return useMutation({
    mutationFn: (input: ForgotPasswordInput) =>
      apiFetch<ForgotPasswordResponse>("/v1/auth/forgot-password", { method: "POST", json: input, schema: forgotPasswordResponseSchema }),
  })
}

/** POST /v1/auth/reset-password — reset password with OTP token */
export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8),
})

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

export const resetPasswordResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
})

export type ResetPasswordResponse = z.infer<typeof resetPasswordResponseSchema>

export function useResetPassword() {
  return useMutation({
    mutationFn: (input: ResetPasswordInput) =>
      apiFetch<ResetPasswordResponse>("/v1/auth/reset-password", { method: "POST", json: input, schema: resetPasswordResponseSchema }),
  })
}

/** POST /v1/auth/resend-verification — resend email verification OTP */
export const resendVerificationSchema = z.object({
  email: z.string().email(),
})

export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>

export const resendVerificationResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
})

export type ResendVerificationResponse = z.infer<typeof resendVerificationResponseSchema>

export function useResendVerification() {
  return useMutation({
    mutationFn: (input: ResendVerificationInput) =>
      apiFetch<ResendVerificationResponse>("/v1/auth/resend-verification", { method: "POST", json: input, schema: resendVerificationResponseSchema }),
  })
}

/** POST /v1/auth/verify-email — verify email with 6-digit OTP and start a session */
export const verifyEmailSchema = z.object({
  email: z.string().email(),
  otp: z.string().min(1),
})

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>

export const verifyEmailResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
})

export type VerifyEmailResponse = z.infer<typeof verifyEmailResponseSchema>

export function useVerifyEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: VerifyEmailInput) =>
      apiFetch<VerifyEmailResponse>("/v1/auth/verify-email", { method: "POST", json: input, schema: verifyEmailResponseSchema }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: sessionKeys.viewer })
    },
  })
}

/** MFA endpoints */

/** POST /v1/auth/mfa/challenge — complete post-login MFA challenge with TOTP code */
export const mfaChallengeSchema = z.object({
  token: z.string().min(1),
})

export type MfaChallengeInput = z.infer<typeof mfaChallengeSchema>

export const mfaChallengeResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
})

export type MfaChallengeResponse = z.infer<typeof mfaChallengeResponseSchema>

export function useMfaChallenge() {
  return useMutation({
    mutationFn: (input: MfaChallengeInput) =>
      apiFetch<MfaChallengeResponse>("/v1/auth/mfa/challenge", { method: "POST", json: input, schema: mfaChallengeResponseSchema }),
  })
}

/** POST /v1/auth/mfa/setup — generate TOTP secret for MFA enrollment */
export const mfaSetupResponseSchema = z.object({
  secret: z.string(),
  otpauthUrl: z.string(),
})

export type MfaSetupResponse = z.infer<typeof mfaSetupResponseSchema>

export function useMfaSetup() {
  return useMutation({
    mutationFn: () => apiFetch<MfaSetupResponse>("/v1/auth/mfa/setup", { method: "POST", schema: mfaSetupResponseSchema }),
  })
}

/** POST /v1/auth/mfa/disable — disable 2FA (requires current TOTP code) */
export function useMfaDisable() {
  return useMutation({
    mutationFn: (input: MfaChallengeInput) =>
      apiFetch<MfaChallengeResponse>("/v1/auth/mfa/disable", { method: "POST", json: input, schema: mfaChallengeResponseSchema }),
  })
}

/** POST /v1/auth/mfa/verify-code — confirm TOTP code to enable 2FA */
export function useMfaVerifyCode() {
  return useMutation({
    mutationFn: (input: MfaChallengeInput) =>
      apiFetch<MfaChallengeResponse>("/v1/auth/mfa/verify-code", { method: "POST", json: input, schema: mfaChallengeResponseSchema }),
  })
}
