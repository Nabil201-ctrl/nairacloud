import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy Policy", description: "How NairaCloud collects, uses, and protects your data.", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="September 2026">
      <section><h2>What we collect</h2><ul><li>Account details: email, name, and password hash.</li><li>Billing records: Paystack references and invoices. Card numbers never touch our servers.</li><li>Operational data: instance specs, login IPs, and support tickets.</li></ul></section>
      <section><h2>Cookies</h2><p>Sessions live in three cookies: <span className="font-mono text-sm">nc_access</span> and <span className="font-mono text-sm">nc_refresh</span> (httpOnly, unreadable to JavaScript) plus <span className="font-mono text-sm">nc_csrf</span> for request forgery protection. No advertising trackers, no third-party analytics cookies.</p></section>
      <section><h2>What we never do</h2><p>We do not sell your data, read your instance disks, or share account details except to process payments and comply with Nigerian law.</p></section>
      <section><h2>Your rights</h2><p>Export or delete your account any time from settings or by emailing support. Backups of deleted accounts age out within 30 days.</p></section>
    </LegalPage>
  );
}
