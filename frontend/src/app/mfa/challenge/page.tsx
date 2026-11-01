import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { MfaChallengeForm } from "@/components/auth/mfa-challenge-form";

export const metadata: Metadata = { title: "MFA challenge · nairacloud" };

export default function MfaChallengePage() {
  return (
    <AuthShell
      title="Complete MFA challenge"
      subtitle="Enter the 6-digit code from your authenticator app."
      footer={
        <>
          Can't access your app?{" "}
          <Link href="/login" className="font-medium text-white hover:text-[#ff7a4d]">
            Log in without MFA
          </Link>
        </>
      }
    >
      <MfaChallengeForm />
    </AuthShell>
  );
}
