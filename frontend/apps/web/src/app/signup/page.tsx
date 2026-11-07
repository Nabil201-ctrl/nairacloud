import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Sign up · NairaCloud" };

export default function SignupPage({ searchParams }: { searchParams: { google?: string; email?: string; name?: string } }) {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Connect a repo and get a live URL in minutes."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-white hover:text-[#86efac]">
            Log in
          </Link>
        </>
      }
    >
      <SignupForm googleSignup={searchParams.google === "1"} prefillEmail={searchParams.email ?? ""} prefillName={searchParams.name ?? ""} />
    </AuthShell>
  );
}
