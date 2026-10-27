export type ApiErrorCode = "UNAUTHORIZED" | "FORBIDDEN" | "CSRF_REJECTED" | "EMAIL_UNVERIFIED" | "INVALID_CREDENTIALS" | "OTP_INVALID" | "OTP_EXPIRED" | "NO_CAPACITY" | "PAYMENT_REQUIRED" | "HOSTNAME_TAKEN" | "HOST_IN_USE" | "SUSPENDED" | "NOT_RUNNING" | "RATE_LIMITED" | "UNKNOWN";

export type ApiEnvelope<T> = { success: true; data: T; meta?: { page: number; limit: number; total: number; totalPages: number }; requestId: string } | { success: false; error: { code: string; message: string; details?: unknown }; requestId: string };

export class ApiError extends Error {
  code: ApiErrorCode;
  requestId: string;
  constructor(code: ApiErrorCode, message: string, requestId: string) {
    super(message);
    this.code = code;
    this.requestId = requestId;
  }
}

/** In-memory CSRF fallback when the cookie Domain is not readable on this origin. */
let csrfToken: string | null = null;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m?.[1] ? decodeURIComponent(m[1] as string) : null;
}

function rememberCsrf(res: Response): void {
  const header = res.headers.get("X-CSRF-Token");
  if (header) csrfToken = header;
}

function currentCsrf(): string | null {
  const cookie = readCookie("nc_csrf");
  if (cookie) return cookie;
  return csrfToken;
}

const MUTATING = new Set(["POST", "PATCH", "PUT", "DELETE"]);
let refreshing: Promise<void> | null = null;

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname + window.location.search;
  if (path.startsWith("/login")) return;
  window.location.assign(`/login?next=${encodeURIComponent(path)}`);
}

/**
 * Gzip-compress a JSON string when worthwhile and supported.
 * Always returns a buffered body (Blob/string) with a known length — never a
 * live ReadableStream. Streaming POST bodies without duplex/Content-Length
 * hung session restore on Vercel→API (`Restoring session…` forever).
 */
async function gzipBody(json: string): Promise<{ body: BodyInit; contentEncoding?: string }> {
  // Tiny payloads (auth refresh `{}`, toggles) are slower compressed and were
  // the stuck-dashboard failure mode when the stream never finished.
  if (json.length < 512 || typeof CompressionStream === "undefined") {
    return { body: json };
  }
  try {
    const stream = new CompressionStream("gzip");
    const writer = stream.writable.getWriter();
    await writer.write(new TextEncoder().encode(json));
    await writer.close();
    const compressed = await new Response(stream.readable).arrayBuffer();
    return { body: new Blob([compressed]), contentEncoding: "gzip" };
  } catch {
    return { body: json };
  }
}

async function doRefresh(base: string): Promise<void> {
  if (!refreshing) {
    refreshing = fetch(`${base}/v1/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (res) => {
        rememberCsrf(res);
        if (!res.ok) {
          throw new ApiError("UNAUTHORIZED", "Session expired", "");
        }
      })
      .finally(() => {
        refreshing = null;
      });
  }
  await refreshing;
}

export function createClient(base: string) {
  async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
    // Multipart bodies must keep the browser-generated boundary header.
    if (!isFormData) headers.set("Content-Type", "application/json");

    let requestBody: BodyInit | null = null;
    if (!isFormData && init.body !== undefined) {
      const json = typeof init.body === "string" ? init.body : JSON.stringify(init.body);
      const encoded = await gzipBody(json);
      requestBody = encoded.body;
      if (encoded.contentEncoding) headers.set("Content-Encoding", encoded.contentEncoding);
    }

    if (MUTATING.has(method)) {
      const csrf = currentCsrf();
      if (csrf) headers.set("X-CSRF-Token", csrf);
    }
    const fetchInit: RequestInit = { ...init, method, headers, credentials: "include" };
    if (requestBody !== null) fetchInit.body = requestBody;
    const res = await fetch(`${base}${path}`, fetchInit);
    rememberCsrf(res);
    const parsed = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
    if (parsed && parsed.success) return parsed.data;
    const code = (parsed && !parsed.success ? parsed.error.code : "UNKNOWN") as ApiErrorCode;
    if (res.status === 401 && code === "UNAUTHORIZED" && !retried && !path.includes("/auth/refresh")) {
      try {
        await doRefresh(base);
      } catch {
        redirectToLogin();
        throw new ApiError("UNAUTHORIZED", "Session expired", parsed?.requestId ?? "");
      }
      return request<T>(path, init, true);
    }
    // Cross-origin setups can lose the readable CSRF cookie (or the in-memory
    // token) after a full navigation. /v1/auth/refresh issues a fresh token in
    // both the cookie and X-CSRF-Token header, so retry the call with it.
    if (
      res.status === 403 &&
      code === "CSRF_REJECTED" &&
      !retried &&
      MUTATING.has(method)
    ) {
      try {
        await doRefresh(base);
      } catch {
        redirectToLogin();
        throw new ApiError("CSRF_REJECTED", "Session expired", parsed?.requestId ?? "");
      }
      return request<T>(path, init, true);
    }
    if (res.status === 401 && code === "UNAUTHORIZED" && retried) {
      redirectToLogin();
    }
    throw new ApiError(code, (parsed && !parsed.success ? parsed.error.message : res.statusText) || "Request failed", (parsed?.requestId ?? ""));
  }
  return {
    get: <T>(p: string) => request<T>(p),
    post: <T>(p: string, json?: unknown) => request<T>(p, { method: "POST", body: JSON.stringify(json ?? {}) }),
    patch: <T>(p: string, json?: unknown) => request<T>(p, { method: "PATCH", body: JSON.stringify(json ?? {}) }),
    del: <T>(p: string, json?: unknown) => request<T>(p, { method: "DELETE", body: JSON.stringify(json ?? {}) }),
    upload: <T>(p: string, form: FormData) => request<T>(p, { method: "POST", body: form }),
  };
}
