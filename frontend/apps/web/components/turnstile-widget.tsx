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

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Already loaded
    const tw = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
    if (tw) {
      setReady(true);
      return;
    }

    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      setReady(true);
    };
    script.onerror = () => {
      onError?.("Failed to load Turnstile script");
    };
    document.head.appendChild(script);

    return () => {
      // Don't remove the script on unmount — it may be shared
    };
  }, [onError]);

  useEffect(() => {
    if (!ready || !containerRef.current || widgetIdRef.current !== null) return;

    const tw = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
    if (!tw) return;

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
    return (
      <div ref={containerRef} style={{ display: "none" }} />
    );
  }

  return <div ref={containerRef} className="w-full" />;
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
