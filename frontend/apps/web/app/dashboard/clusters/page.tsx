import { redirect } from "next/navigation";

/** Apps deploy as instances; keep this path as a redirect for old bookmarks. */
export default function ClustersRedirectPage() {
  redirect("/dashboard/instances");
}
