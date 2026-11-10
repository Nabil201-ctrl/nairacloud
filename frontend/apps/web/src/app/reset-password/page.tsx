import { createMetadata } from "@/lib/metadata";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata = createMetadata({
  title: "Reset password",
  description: "Choose a new password for your NairaCloud account.",
  path: "/reset-password",
  noIndex: true,
});
export const dynamic = "force-dynamic";

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your new password below."
      footer={
        <>
          Remember your password?{" "}
          <Link href="/login" className="font-medium text-white hover:text-[#86efac]">
            Log in
          </Link>
        </>
      }
    >
      <Suspense fallback={<div className="animate-pulse">Loading…</div>}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
