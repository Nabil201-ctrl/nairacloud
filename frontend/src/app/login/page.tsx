import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Log in · nairacloud" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to pick up where your deploys left off."
      footer={
        <>
          New to nairacloud?{" "}
          <Link href="/signup" className="font-medium text-white hover:text-[#86efac]">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
