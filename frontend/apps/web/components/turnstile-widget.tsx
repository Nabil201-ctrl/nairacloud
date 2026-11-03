"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface TurnstileWidgetProps {
  /** Cloudflare Turnstile site key (public) */
  siteKey: string;
  /** Called when a token is successfully issued */
  onVerify: (token: string) => void;
  /** Called when verification fails or expires */
  onError?: (error: string) => void;
  /** Widget theme: 'light' | 'dark' */
  theme?: "light" | "dark";
  /** Widget size: 'compact' | 'invisible' */
  size?: "compact" | "invisible";
}

const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1500;

/** Dev-only bypass for environments that cannot reach Cloudflare's CDN. */
const DEV_BYPASS =
  process.env.NODE_ENV !== "production" &&
  (process.env.NEXT_PUBLIC_NC_DEV_BYPASS ?? process.env.NEXT_PUBLIC_DEV_BYPASS) === "1";

/**
 * Cloudflare Turnstile widget.
 *
 * Renders an invisible or compact Turnstile challenge. On successful
 * verification, calls `onVerify(token)` with the siteverify token to send
 * to the backend.
 */
export function TurnstileWidget({
  siteKey,
  onVerify,
  onError,
  theme = "light",
  size = "compact",
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [siteKeyMissing, setSiteKeyMissing] = useState(false);

  const fakeVerify = useCallback(() => {
    onVerify("dev-bypass-turnstile-token");
  }, [onVerify]);

  const reset = useCallback(() => {
    if (widgetIdRef.current !== null && typeof window !== "undefined") {
      const tw = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
      if (tw) {
        tw.reset(widgetIdRef.current);
      }
    }
  }, []);

  const execute = useCallback(() => {
    if (widgetIdRef.current !== null && typeof window !== "undefined") {
      const tw = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
      if (tw) {
        tw.execute(widgetIdRef.current);
      }
    }
  }, []);

  const loadScript = useCallback((): Promise<void> => {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(
        `script[src="${TURNSTILE_SCRIPT_URL}"]`,
      );
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("load")), {
          once: true,
        });
        return;
      }

      const script = document.createElement("script");
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("load"));
      document.head.appendChild(script);
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Already loaded
    const tw = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
    if (tw) {
      setReady(true);
      setFailed(false);
      return;
    }

    let attempts = 0;
    const tryLoad = async () => {
      attempts += 1;
      try {
        await loadScript();
        setReady(true);
        setFailed(false);
      } catch {
        if (attempts < MAX_RETRIES) {
          setTimeout(tryLoad, RETRY_DELAY_MS * attempts);
        } else {
          setFailed(true);
          if (DEV_BYPASS) {
            // In dev, auto-issue a fake token so forms remain usable
            // without Cloudflare CDN access.
            fakeVerify();
          } else {
            onError?.("Failed to load Turnstile script");
          }
        }
      }
    };

    tryLoad();

    return () => {
      // Don't remove the script on unmount — it may be shared
    };
  }, [loadScript, onError, fakeVerify, DEV_BYPASS]);

  useEffect(() => {
    if (!ready || !containerRef.current || widgetIdRef.current !== null) return;

    const tw = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
    if (!tw) return;

    if (!siteKey) {
      setSiteKeyMissing(true);
      setFailed(true);
      return;
    }

    widgetIdRef.current = tw.render(containerRef.current, {
      sitekey: siteKey,
      theme,
      size,
      callback: (token: string) => {
        onVerify(token);
      },
      "error-callback": (errorCode: string) => {
        onError?.(errorCode);
      },
      "expired-callback": () => {
        widgetIdRef.current = null;
        onError?.("expired");
      },
    });
  }, [ready, siteKey, theme, size, onVerify, onError]);

  if (size === "invisible") {
    return <div ref={containerRef} style={{ display: "none" }} />;
  }

  if (failed && !DEV_BYPASS) {
    return (
      <div ref={containerRef} className="w-full">
        <p className="text-[12px] text-danger text-center">
          {siteKeyMissing
            ? "Turnstile is not configured. Set NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY."
            : "Turnstile unavailable. Check your connection and refresh."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex w-full items-center justify-center py-2">
      <div className="inline-flex w-full max-w-md items-center justify-center rounded-2xl border border-border-surface bg-surface px-4 py-3 shadow-sm">
        <div ref={containerRef} className="w-full" />
      </div>
    </div>
  );
}

interface TurnstileGlobal {
  render: (
    container: HTMLElement | string,
    options: {
      sitekey: string;
      theme?: "light" | "dark";
      size?: "compact" | "invisible";
      callback: (token: string) => void;
      "error-callback"?: (code: string) => void;
      "expired-callback"?: () => void;
    },
  ) => number;
  reset: (widgetId: number) => void;
  execute: (widgetId: number) => Promise<void>;
  remove: (widgetId: number) => void;
  getResponse: (widgetId?: number) => string | null;
}
