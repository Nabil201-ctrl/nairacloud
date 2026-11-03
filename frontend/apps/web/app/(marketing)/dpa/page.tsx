import type { Metadata } from "next";
import { LegalDocumentBody, LegalPage } from "@/components/legal-page";
import { getLegalDocument } from "@/lib/public";

export const metadata: Metadata = {
  title: "Data Processing Agreement",
  description: "The data processing agreement between you and NairaCloud.",
  alternates: { canonical: "/dpa" },
};

export const revalidate = 300;

export default async function DpaPage() {
  const doc = await getLegalDocument("dpa");
  return (
    <LegalPage title="Data processing agreement" updated={doc?.lastUpdated ?? "recently"}>
      <LegalDocumentBody html={doc?.contentHtml} />
    </LegalPage>
  );
}
