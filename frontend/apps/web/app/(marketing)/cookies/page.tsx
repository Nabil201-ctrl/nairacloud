import type { Metadata } from "next";
import { LegalDocumentBody, LegalPage } from "@/components/legal-page";
import { getLegalDocument } from "@/lib/public";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "The cookies NairaCloud uses, why, and how to control them.",
  alternates: { canonical: "/cookies" },
};

export const revalidate = 300;

export default async function CookiesPage() {
  const doc = await getLegalDocument("cookies");
  return (
    <LegalPage title="Cookie policy" updated={doc?.lastUpdated ?? "recently"}>
      <LegalDocumentBody html={doc?.contentHtml} />
    </LegalPage>
  );
}
