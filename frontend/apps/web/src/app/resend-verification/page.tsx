import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResendVerificationForm } from "@/components/auth/resend-verification-form";

export const metadata: Metadata = { title: "Resend verification · nairacloud" };

export default function ResendVerificationPage() {
  return (
    <AuthShell
      title="Resend verification code"
      subtitle="Enter your email and we'll send a new verification code."
      footer={
        <>
          Already have a code?{" "}
          <Link href="/verify-email" className="font-medium text-white hover:text-[#86efac]">
            Verify email
          </Link>
        </>
      }
    >
      <ResendVerificationForm />
    </AuthShell>
  );
}
