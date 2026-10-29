"use client";

import { useCallback } from "react";
import { cn } from "@nairacloud/ui";

const GoogleIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    className="shrink-0"
  >
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66v-2.77c-1.16-.79-1.97-1.94-2.21-3.31H12v-2.55c-1.44 0-2.63.28-3.66.73v3.43c2.11.41 4.42.25 6.28-.95z"
    />
    <path
      fill="#FBBC05"
      d="M12 23c-2.97 0-5.46-.98 7.28-2.66v-2.77c1.16-.79-1.97-1.94-2.21-3.31H12v-2.55c1.44 0-2.63-.28-3.66-.73v3.43c-2.11-.41-4.42-.25-6.28.95z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64v2.01H12V7.05c-2.11-.41-4.42-.25-6.28.95v3.43c1.03-.45 2.22-.73 3.66-.73z"
    />
  </svg>
);

const BASE_CLASSES =
  "press inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#dadce0] bg-white px-4 py-2 text-[14px] font-medium text-[#3c4043] shadow-sm hover:border-[#888] hover:shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-[#4285F4] focus:ring-offset-1 active:bg-[#f8f9fa]";

const DISABLED_CLASSES =
  "opacity-60 pointer-events-none cursor-not-allowed";

export function GoogleSignInButton({
  className,
  disabled,
}: {
  className?: string;
  disabled?: boolean;
}): JSX.Element {
  const handleClick = useCallback(() => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
    window.location.assign(`${base}/v1/auth/google/login`);
  }, []);

  if (disabled) {
    return (
      <span
        className={cn(BASE_CLASSES, DISABLED_CLASSES, className)}
      >
        <GoogleIcon />
        <span>Continue with Google</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(BASE_CLASSES, className)}
    >
      <GoogleIcon />
      <span>Continue with Google</span>
    </button>
  );
}
