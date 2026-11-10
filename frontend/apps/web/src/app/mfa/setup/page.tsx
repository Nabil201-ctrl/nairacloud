import { createMetadata } from "@/lib/metadata";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaSetupForm } from "@/components/auth/mfa-setup-form";

export const metadata = createMetadata({
  title: "Set up MFA",
  description: "Enable multi-factor authentication on your NairaCloud account.",
  path: "/mfa/setup",
  noIndex: true,
});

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
