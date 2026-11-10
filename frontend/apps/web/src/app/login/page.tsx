import { createMetadata } from "@/lib/metadata";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata = createMetadata({
  title: "Log in",
  description: "Log in to your NairaCloud account.",
  path: "/login",
  noIndex: true,
});
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to pick up where your deploys left off."
      footer={
        <>
          New to NairaCloud?{" "}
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
