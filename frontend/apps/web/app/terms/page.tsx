import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms of Service", description: "NairaCloud terms of service.", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="September 2026">
      <section><h2>The service</h2><p>NairaCloud rents you virtual compute on shared infrastructure, billed monthly in Nigerian naira through Paystack. Plans describe vCPU, RAM, and SSD; the control plane provisions on a best-effort basis within stated capacity.</p></section>
      <section><h2>Your account</h2><p>You register with a real email address and verify it before the dashboard unlocks. You are responsible for your SSH keys, API tokens, and anything deployed with them. Tell support immediately if credentials leak.</p></section>
      <section><h2>Billing</h2><p>Charges run through Paystack in naira, with an invoice for every payment. A failed payment starts a 3-day grace period with email warnings. If it is still unpaid, instances are suspended, then deleted 14 days later along with their data.</p></section>
      <section><h2>Acceptable use</h2><p>The <a className="text-accent" href="/aup">acceptable use policy</a> is part of these terms. Abuse, spam, and crypto-mining on shared nodes get accounts suspended without a grace period.</p></section>
      <section><h2>Liability</h2><p>Keep your own backups of anything you cannot lose. Our liability for any incident is limited to the fees you paid in the month it happened.</p></section>
    </LegalPage>
  );
}
