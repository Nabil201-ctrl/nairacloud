import { z } from "zod"

/** Base URL of the nairacloud API. Empty = same origin (proxied via Next.js rewrites). */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? ""

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown
  readonly code: string
  readonly requestId: string
  constructor(status: number, body: unknown, message = `API request failed with ${status}`) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.body = body
    const parsed = body && typeof body === "object" && !Array.isArray(body) ? body as { error?: { code?: string; message?: string; details?: unknown }; requestId?: string } : {}
    this.code = parsed.error?.code ?? String(status)
    this.requestId = parsed.requestId ?? ""
  }
}

/** In-memory CSRF fallback when the cookie Domain is not readable on this origin. */
let csrfToken: string | null = null

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))
  return m?.[1] ? decodeURIComponent(m[1]) : null
}

function rememberCsrf(res: Response): void {
  const header = res.headers.get("X-CSRF-Token")
  if (header) csrfToken = header
}

function currentCsrf(): string | null {
  const cookie = readCookie("nc_csrf")
  if (cookie) return cookie
  return csrfToken
}

const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"])
let refreshing: Promise<void> | null = null

function redirectToLogin(): void {
  if (typeof window === "undefined") return
  const path = window.location.pathname + window.location.search
  if (path.startsWith("/login")) return
  // Clear client-readable auth cookies so the Next middleware doesn't
  // immediately bounce us back to /dashboard on an expired/invalid session.
  clearAuthCookiesClient()
  window.location.assign(`/login?next=${encodeURIComponent(path)}`)
}

function clearAuthCookiesClient(): void {
  if (typeof document === "undefined") return
  const domain = `domain=${window.location.hostname.includes('.') ? window.location.hostname.split('.').slice(-2).join('.') : window.location.hostname}; `
  for (const name of ["nc_access", "nc_refresh", "nc_csrf"]) {
    document.cookie = `${name}=; Max-Age=0; path=/; ${domain}secure; samesite=lax`
    document.cookie = `${name}=; Max-Age=0; path=/; ${domain}`
  }
}

async function doRefresh(base: string): Promise<void> {
  if (!refreshing) {
    refreshing = fetch(`${base}/v1/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (res) => {
        rememberCsrf(res)
        if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null), "Session expired")
      })
      .finally(() => {
        refreshing = null
      })
  }
  await refreshing
}

/** Credential endpoints return 401 for bad input — do not treat that as an
 *  expired session or the login form shows "Session expired" instead of
 *  "Invalid email or password". */
function shouldAttemptRefresh(path: string): boolean {
  if (path.includes("/auth/refresh")) return false
  return !/\/auth\/(login|logout|signup|forgot-password|reset-password|resend-verification|verify-email|mfa\/challenge|google)/.test(
    path,
  )
}

/** Rotate the access JWT once. Call before dashboard data fetches when the
 *  access cookie may be past JWT_ACCESS_TTL while nc_refresh is still valid. */
export async function ensureFreshSession(): Promise<boolean> {
  try {
    await doRefresh(API_URL)
    return true
  } catch {
    return false
  }
}

type ApiEnvelope = {
  success: boolean
  data?: unknown
  error?: { code: string; message: string; details?: unknown }
  requestId?: string
}

function parseEnvelope(body: unknown): ApiEnvelope | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null
  const candidate = body as Partial<ApiEnvelope>
  return typeof candidate.success === "boolean" ? candidate as ApiEnvelope : null
}

/**
 * Idempotency middleware can replay a previously enveloped response after a
 * deployment/interceptor-order change. Unwrap nested success envelopes before
 * applying endpoint schemas, while preserving the outer request ID.
 */
function unwrapResponseData(envelope: ApiEnvelope): unknown {
  let data = envelope.data
  for (let depth = 0; depth < 3; depth += 1) {
    const nested = parseEnvelope(data)
    if (!nested?.success) break
    data = nested.data
  }
  return data
}

type ApiFetchOptions<T> = Omit<RequestInit, "body"> & {
  /** Validates the response envelope's `data` field. Accepts schemas with a
   *  transformed input (e.g. `z.preprocess`), whose input type is `unknown`. */
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
  /** Sent as JSON. */
  json?: unknown
}

/**
 * Typed request to the nairacloud API. Unwraps the `{ success, data, ... }` envelope, sends
 * cookies (nc_access / nc_refresh / nc_csrf), attaches the CSRF token on mutating requests, and
 * retries once with /v1/auth/refresh on 401. Use inside TanStack Query queryFn / mutationFn.
 */
export async function apiFetch<T>(path: string, { schema, json, headers, ...init }: ApiFetchOptions<T>): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase()

  const fetchHeaders = new Headers({
    Accept: "application/json",
    ...(json !== undefined && { "Content-Type": "application/json" }),
    ...headers,
  })

  let body: BodyInit | null = null
  if (json !== undefined) {
    body = JSON.stringify(json)
  }

  if (MUTATING.has(method)) {
    const csrf = currentCsrf()
    if (csrf) fetchHeaders.set("X-CSRF-Token", csrf)
  }

  const attempt = async (retried = false): Promise<T> => {
    const res = await fetch(`${API_URL}${path}`, {
      credentials: "include",
      ...init,
      method,
      headers: fetchHeaders,
      body,
    })
    rememberCsrf(res)

    const raw = await res.json().catch(() => null)
    const envelope = parseEnvelope(raw)

    if (envelope && envelope.success) {
      try {
        return schema.parse(unwrapResponseData(envelope))
      } catch (error) {
        // Keep the response body out of logs/errors (it may contain user data),
        // but expose Zod's field-level validation issues so API/frontend
        // contract drift can be diagnosed instead of showing a generic error.
        const issues =
          error instanceof z.ZodError
            ? error.issues.map((issue) => ({
                path: issue.path.join(".") || "response",
                message: issue.message,
              }))
            : []
        const detail = issues.length
          ? issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")
          : "The API returned data that does not match the expected schema"

        throw new ApiError(
          res.status,
          {
            error: {
              code: "validation_error",
              message: "Invalid response format",
              details: issues,
            },
            requestId: envelope.requestId,
          },
          `Invalid response format — ${detail}`,
        )
      }
    }

    // 401: retry once with token refresh (skip login/signup — those 401s are credentials).
    if (res.status === 401 && !retried && shouldAttemptRefresh(path)) {
      try {
        await doRefresh(API_URL)
      } catch {
        redirectToLogin()
        throw new ApiError(401, raw, "Session expired")
      }
      return attempt(true)
    }

    const code = (envelope && !envelope.success ? envelope.error?.code : String(res.status))
    const message = (envelope && !envelope.success ? envelope.error?.message : res.statusText) || "Request failed"
    const requestId = (envelope && envelope.requestId) ?? ""
    throw new ApiError(res.status, { error: { code, message }, requestId }, message)
  }

  return attempt()
}
