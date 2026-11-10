import { createMetadata } from "@/lib/metadata";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaChallengeForm } from "@/components/auth/mfa-challenge-form";

export const metadata = createMetadata({
  title: "MFA challenge",
  description: "Complete multi-factor authentication to continue.",
  path: "/mfa/challenge",
  noIndex: true,
});

export default function MfaChallengePage() {
  return (
    <AuthShell
      title="Complete MFA challenge"
      subtitle="Enter the 6-digit code from your authenticator app."
      footer={
        <>
          Can't access your app?{" "}
          <Link href="/login" className="font-medium text-white hover:text-[#86efac]">
            Log in without MFA
          </Link>
        </>
      }
    >
      <MfaChallengeForm />
    </AuthShell>
  );
}
