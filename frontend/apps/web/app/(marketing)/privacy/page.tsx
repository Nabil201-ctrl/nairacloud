import type { Metadata } from "next";
import { LegalDocumentBody, LegalPage } from "@/components/legal-page";
import { getLegalDocument } from "@/lib/public";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How NairaCloud collects, uses, stores, and protects your data.",
  alternates: { canonical: "/privacy" },
};

export const revalidate = 300;

export default async function PrivacyPage() {
  const doc = await getLegalDocument("privacy");
  return (
    <LegalPage title="Privacy policy" updated={doc?.lastUpdated ?? "recently"}>
      <LegalDocumentBody html={doc?.contentHtml} />
    </LegalPage>
  );
}
