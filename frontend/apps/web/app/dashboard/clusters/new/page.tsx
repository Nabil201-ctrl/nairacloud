import { redirect } from "next/navigation";

/** Marketplace deploy lives on the instance wizard (imageType=app). */
export default function NewClusterRedirectPage({
  searchParams,
}: {
  searchParams?: { app?: string; plan?: string };
}) {
  const q = new URLSearchParams();
  q.set("imageType", "app");
  if (searchParams?.app) q.set("app", searchParams.app);
  if (searchParams?.plan) q.set("plan", searchParams.plan);
  redirect(`/dashboard/instances/new?${q.toString()}`);
}
