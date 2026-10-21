import type { Metadata } from "next";
import { LegalDocumentBody, LegalPage } from "@/components/legal-page";
import { getLegalDocument } from "@/lib/public";

export const metadata: Metadata = {
  title: "Acceptable Use Policy",
  description: "What you may and may not run on NairaCloud — plain English, with consequences.",
  alternates: { canonical: "/aup" },
};

export const revalidate = 300;

export default async function AupPage() {
  const doc = await getLegalDocument("acceptable-use");
  return (
    <LegalPage title="Acceptable use policy" updated={doc?.lastUpdated ?? "recently"}>
      <LegalDocumentBody html={doc?.contentHtml} />
    </LegalPage>
  );
}
