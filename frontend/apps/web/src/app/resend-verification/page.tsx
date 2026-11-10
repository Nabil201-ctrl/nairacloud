import { createMetadata } from "@/lib/metadata";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResendVerificationForm } from "@/components/auth/resend-verification-form";

export const metadata = createMetadata({
  title: "Resend verification",
  description: "Resend your NairaCloud email verification link.",
  path: "/resend-verification",
  noIndex: true,
});

export default function ResendVerificationPage() {
  return (
    <AuthShell
      title="Resend verification link"
      subtitle="Enter your email and we'll send a new verification link."
      footer={
        <>
          Already have a link?{" "}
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
