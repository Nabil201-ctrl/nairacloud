import { ApiError, type ApiErrorCode } from "@nairacloud/api-client";

const API_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  UNAUTHORIZED: "Your session expired. Sign in again to continue.",
  FORBIDDEN: "You don’t have permission to do that.",
  CSRF_REJECTED: "Your session security check expired. Refresh the page and try again.",
  EMAIL_UNVERIFIED: "Verify your email before continuing.",
  INVALID_CREDENTIALS: "That email or password doesn’t match.",
  OTP_INVALID: "That verification code isn’t correct. Check it and try again.",
  OTP_EXPIRED: "That verification code has expired. Request a new one.",
  NO_CAPACITY: "There isn’t capacity for that plan right now. Try another plan or region.",
  PAYMENT_REQUIRED: "Payment is required before you can continue.",
  HOSTNAME_TAKEN: "That hostname is already taken. Choose another one.",
  HOST_IN_USE: "That host is already attached somewhere else.",
  SUSPENDED: "This instance is suspended. Settle the outstanding balance to continue.",
  NOT_RUNNING: "This instance isn’t running. Start it and try again.",
  RATE_LIMITED: "Too many requests. Wait a moment, then try again.",
};

const TECHNICAL_MESSAGES = new Set([
  "Request failed",
  "Internal Server Error",
  "Failed to fetch",
  "NetworkError",
  "Load failed",
]);

function readable(message: string | undefined, fallback: string): string {
  const text = message?.trim();
  if (!text || TECHNICAL_MESSAGES.has(text)) return fallback;
  return text;
}

export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof ApiError) {
    return API_MESSAGES[error.code] ?? readable(error.message, fallback);
  }
  if (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") {
    return "That took too long. Check your connection and try again.";
  }
  if (error instanceof TypeError) {
    return "We couldn’t reach NairaCloud. Check your connection and try again.";
  }
  if (error instanceof Error) {
    return readable(error.message, fallback);
  }
  return fallback;
}

export function errorReference(error: unknown): string | undefined {
  return error instanceof ApiError && error.requestId ? `Request ${error.requestId}` : undefined;
}
