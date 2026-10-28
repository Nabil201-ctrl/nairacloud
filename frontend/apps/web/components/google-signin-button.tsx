"use client";

import Link from "next/link";

export function GoogleSignInButton({ className }: { className?: string }): JSX.Element {
  const googleLoginUrl = "/v1/auth/google/login";
  return (
    <Link
      href={googleLoginUrl}
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: 9,
        borderRadius: 4,
        border: "1px solid #e5e5e5",
        background: "#ffffff",
        color: "#333333",
        fontSize: 13,
        fontWeight: 500,
        cursor: "pointer",
        transition: "all 0.15s ease",
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        style={{ display: "inline-block", marginRight: 8 }}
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
          d="M12 23c-2.97 0-5.46-.98-7.28-2.66v-2.77c1.16-.79 1.97-1.94 2.21-3.31H12v-2.55c1.44 0 2.63-.28 3.66-.73v3.43c-2.11-.41-4.42-.25-6.28.95z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64v2.01H12V7.05c-2.11-.41-4.42-.25-6.28.95v3.43c1.03-.45 2.22-.73 3.66-.73z"
        />
      </svg>
      Continue with Google
    </Link>
  );
}
