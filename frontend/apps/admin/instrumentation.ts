export async function register() {
  // No-op — PostHog server client is created lazily in onRequestError.
}

export const onRequestError = async (
  err: unknown,
  request: { headers?: { cookie?: string | string[] } },
  _context: unknown,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { getPostHogServer } = await import("./lib/posthog-server");
  const posthog = getPostHogServer();
  if (!posthog) return;

  let distinctId: string | undefined;
  const cookieHeader = request.headers?.cookie;
  const cookie = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : cookieHeader;
  if (cookie) {
    const match = cookie.match(/ph_phc_.*?_posthog=([^;]+)/);
    if (match?.[1]) {
      try {
        const data = JSON.parse(decodeURIComponent(match[1]));
        distinctId = data?.distinct_id;
      } catch {
        /* ignore malformed cookie */
      }
    }
  }

  await posthog.captureExceptionImmediate(err, distinctId);
};
