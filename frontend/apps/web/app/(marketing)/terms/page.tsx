import type { Metadata } from "next";
import { LegalDocumentBody, LegalPage } from "@/components/legal-page";
import { getLegalDocument } from "@/lib/public";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "NairaCloud terms of service — the legal agreement between you and NairaCloud.",
  alternates: { canonical: "/terms" },
};

export const revalidate = 300;

export default async function TermsPage() {
  const doc = await getLegalDocument("terms");
  return (
    <LegalPage title="Terms of service" updated={doc?.lastUpdated ?? "recently"}>
      <LegalDocumentBody html={doc?.contentHtml} />
    </LegalPage>
  );
}
