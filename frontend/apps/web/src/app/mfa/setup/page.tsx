import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaSetupForm } from "@/components/auth/mfa-setup-form";

export const metadata: Metadata = { title: "Set up MFA · nairacloud" };

export default function MfaSetupPage() {
  return (
    <AuthShell
      title="Set up two-factor authentication"
      subtitle="Scan the QR code with your authenticator app."
      footer={
        <>
          Skip for now?{" "}
          <Link href="/dashboard" className="font-medium text-white hover:text-[#86efac]">
            Go to dashboard
          </Link>
        </>
      }
    >
      <MfaSetupForm />
    </AuthShell>
  );
}
