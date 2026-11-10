import { createMetadata } from "@/lib/metadata";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailForm } from "@/components/auth/verify-email-form";

export const metadata = createMetadata({
  title: "Verify email",
  description: "Verify the email address on your NairaCloud account.",
  path: "/verify-email",
  noIndex: true,
});

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; email?: string }>;
}) {
  const params = await searchParams;
  const initialToken = params.token ?? undefined;
  const initialEmail = params.email ?? undefined;

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Click the verification link in your email, or enter the 6-digit code below."
      footer={
        <>
          Didn't receive a link?{" "}
          <Link href="/resend-verification" className="font-medium text-white hover:text-[#86efac]">
            Resend link
          </Link>
        </>
      }
    >
      <VerifyEmailForm initialToken={initialToken} initialEmail={initialEmail} />
    </AuthShell>
  );
}
