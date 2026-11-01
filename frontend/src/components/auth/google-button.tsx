"use client";

import { useRouter } from "next/navigation";
import type { ButtonHTMLAttributes } from "react";

export type GoogleButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Called when the user completes Google sign-in (after the OAuth redirect returns). */
  onSuccess?: () => void;
  disabled?: boolean;
};

/**
 * Google Sign-In button using the backend's server-side OAuth redirect flow.
 * Clicking sends the user to GET /v1/auth/google/login, which redirects to Google.
 * After the user authorizes, Google redirects to /v1/auth/google/callback, which
 * sets the nc_access / nc_refresh cookies and returns to the frontend.
 */
export function GoogleButton({ onSuccess, disabled, className, ...props }: GoogleButtonProps) {
  const router = useRouter();

  const handleClick = () => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const next = encodeURIComponent(`${origin}/login?provider=google`);
    window.location.assign(`${apiUrl}/v1/auth/google/login?next=${next}`);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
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
      Continue with Google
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
