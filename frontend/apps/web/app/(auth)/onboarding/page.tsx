import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth-server";
import { OnboardingForm } from "./onboarding-form";

export const metadata = {
  robots: { index: false, follow: false },
  title: "Onboarding · NairaCloud",
};

export default async function OnboardingPage() {
  if (!cookies().get("nc_access")) redirect("/login");
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.status === "PENDING_VERIFICATION") redirect("/verify-email");
  if (user.status !== "ACTIVE") redirect("/login");
  return (
    <Suspense>
      <OnboardingForm />
    </Suspense>
  );
}
