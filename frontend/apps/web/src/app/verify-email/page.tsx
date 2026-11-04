import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";

export const metadata: Metadata = { title: "Verify email · NairaCloud" };

export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the 6-digit code sent to your inbox."
      footer={
        <>
          Didn't receive a code?{" "}
          <Link href="/resend-verification" className="font-medium text-white hover:text-[#86efac]">
            Resend code
          </Link>
        </>
      }
    >
      <VerifyEmailForm />
    </AuthShell>
  );
}
