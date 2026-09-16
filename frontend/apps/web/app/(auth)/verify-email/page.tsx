import { redirect } from "next/navigation";

/** Email OTP verification is temporarily disabled — accounts activate on signup. */
export default function VerifyEmailPage() {
  redirect("/login");
}
