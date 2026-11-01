"use client";

import { useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes } from "react";

export type GoogleButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Called with the Google ID token credential after the user signs in with Google. */
  onCredential: (credential: string) => void;
  disabled?: boolean;
};

/**
 * Google Sign-In button using the Google Identity Services SDK.
 * Loads https://accounts.google.com/gsi/client on mount and renders the native
 * Google One Tap / popup button. On success, calls onCredential with the ID token.
 */
export function GoogleButton({ onCredential, disabled, className, ...props }: GoogleButtonProps) {
  const clientIdRef = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError("Google sign-in is not configured (missing NEXT_PUBLIC_GOOGLE_CLIENT_ID).");
      return;
    }
    clientIdRef.current = clientId;

    // Load the Google Identity Services SDK.
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setLoaded(true);
    script.onerror = () => setError("Failed to load Google sign-in SDK.");
    document.head.appendChild(script);

    return () => {
      document.head.removeChild(script);
      setLoaded(false);
      clientIdRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!loaded || !clientIdRef.current || !window.google) return;

    // Render the Google Sign-In button inside the existing button element.
    // We hide the native GSI button and trigger it programmatically on click.
    const handleCredentialResponse = (response: { credential: string }) => {
      onCredential(response.credential);
    };

    try {
      (window.google as any).accounts.id.initialize({
        client_id: clientIdRef.current,
        callback: handleCredentialResponse,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in initialization failed.");
    }
  }, [loaded, onCredential]);

  if (error) {
    return (
      <button
        type="button"
        disabled
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-red-500/30 bg-red-500/10 px-4 text-[15px] font-medium text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {error}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        if (!loaded || !clientIdRef.current || !window.google) return;
        (window.google as any).accounts.id.prompt((notification: any) => {
          if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
            // Fallback to popup if One Tap isn't shown.
            (window.google as any).accounts.id.signIn();
          }
        });
      }}
      disabled={disabled || !loaded}
      {...props}
      className={`flex h-12 w-full items-center justify-center gap-3 rounded-full border border-white/10 bg-[#161616] text-[15px] font-medium text-white transition hover:border-white/20 hover:bg-[#1e1e1e] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#ff5a26]/20 disabled:cursor-not-allowed disabled:opacity-60 ${className ?? ""}`}
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59A14.5 14.5 0 0 1 9.5 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.99 23.99 0 0 0 0 24c0 3.77.9 7.35 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      {loaded ? "Continue with Google" : "Loading Google…"}
    </button>
  );
}

export function OrDivider({ children = "or continue with email" }) {
  return (
    <div className="my-6 flex items-center gap-4">
      <span className="h-px flex-1 bg-white/10" />
      <span className="text-xs text-white/40">{children}</span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}
