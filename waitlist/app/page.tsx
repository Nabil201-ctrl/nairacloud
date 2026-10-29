import { redirect } from "next/navigation";

/** Waitlist decommissioned — new customers sign up on the main site. */
export default async function Home() {
  redirect("https://www.nairacloud.xyz/signup");
}
