import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaVerifyCodeForm } from "@/components/auth/mfa-verify-code-form";

export const metadata: Metadata = { title: "Verify MFA code · nairacloud" };

export default function MfaVerifyCodePage() {
  return (
    <AuthShell
      title="Verify your authenticator code"
      subtitle="Enter the 6-digit code from your app to enable MFA."
      footer={
        <>
          Having trouble?{" "}
          <Link href="/dashboard" className="font-medium text-white hover:text-[#86efac]">
            Go to dashboard
          </Link>
        </>
      }
    >
      <MfaVerifyCodeForm />
    </AuthShell>
  );
}
