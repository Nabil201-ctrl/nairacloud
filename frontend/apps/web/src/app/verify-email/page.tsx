import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";

export const metadata: Metadata = { title: "Verify email · NairaCloud" };

export default function VerifyEmailPage({ searchParams }: { searchParams: { token?: string } }) {
  const initialToken = searchParams.token ?? undefined

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Click the verification link in your email, or paste the token below."
      footer={
        <>
          Didn't receive a link?{" "}
          <Link href="/resend-verification" className="font-medium text-white hover:text-[#86efac]">
            Resend link
          </Link>
        </>
      }
    >
      <VerifyEmailForm initialToken={initialToken} />
    </AuthShell>
  );
}
