"use client";

import { useCallback } from "react";
import { FaGoogle } from "react-icons/fa";
import { cn } from "@nairacloud/ui";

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
        <FaGoogle size={18} />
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
      <FaGoogle size={18} />
      <span>Continue with Google</span>
    </button>
  );
}
