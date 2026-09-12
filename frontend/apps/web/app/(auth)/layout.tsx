import type { Metadata } from "next";
import { AuthBackground } from "@/components/auth-background";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: { default: "Account \u00b7 NairaCloud", template: "%s \u00b7 NairaCloud" },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center px-4 py-12">
      <AuthBackground />
      <div className="relative z-10 w-full flex justify-center">{children}</div>
    </div>
  );
}
