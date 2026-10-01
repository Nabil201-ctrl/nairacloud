import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';
import { join } from 'path';

export interface LegalDocument {
  type: string;
  version: string;
  lastUpdated: string;
  content: string;
  contentHtml?: string;
}

@Injectable()
export class LegalService {
  private readonly documentsPath: string;
  private readonly currentVersions: Record<string, string> = {
    terms: '1.0.0',
    privacy: '1.0.0',
    cookies: '1.0.0',
    'acceptable-use': '1.0.0',
    dpa: '1.0.0',
  };

  constructor(private readonly config: ConfigService) {
    this.documentsPath = config.get('LEGAL_DOCS_PATH') || join(process.cwd(), 'legal-docs');
  }

  async getDocument(type: string, version?: string): Promise<LegalDocument> {
    const validTypes = ['terms', 'privacy', 'cookies', 'acceptable-use', 'dpa'];
    if (!validTypes.includes(type)) {
      throw new Error(`Invalid document type: ${type}`);
    }

    const docVersion = version || this.currentVersions[type];
    const fileName = `${type}-v${docVersion}.md`;
    const filePath = join(this.documentsPath, fileName);

    let content: string;
    try {
      content = readFileSync(filePath, 'utf-8');
    } catch {
      content = this.getDefaultDocument(type);
    }

    return {
      type,
      version: docVersion,
      lastUpdated: this.getLastUpdated(type),
      content,
      contentHtml: this.markdownToHtml(content),
    };
  }

  private getDefaultDocument(type: string): string {
    const defaults: Record<string, string> = {
      terms: this.getDefaultTerms(),
      privacy: this.getDefaultPrivacy(),
      cookies: this.getDefaultCookies(),
      'acceptable-use': this.getDefaultAcceptableUse(),
      dpa: this.getDefaultDPA(),
    };
    return defaults[type] || '# Document Not Found';
  }

  private getLastUpdated(type: string): string {
    const dates: Record<string, string> = {
      terms: '2024-01-15',
      privacy: '2024-01-15',
      cookies: '2024-01-15',
      'acceptable-use': '2024-01-15',
      dpa: '2024-01-15',
    };
    return dates[type] || new Date().toISOString().split('T')[0];
  }

  private markdownToHtml(markdown: string): string {
    return markdown
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/\*\*(.*?)\*\*/gim, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/gim, '<em>$1</em>')
      .replace(
        /\[([^\]]+)\]\(([^)]+)\)/gim,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
      )
      .replace(/\n/gim, '<br>');
  }

  private getDefaultTerms(): string {
    return `# Terms of Use

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Acceptance of Terms

By accessing or using NairaCloud services ("Services"), you agree to be bound by these Terms of Use ("Terms"). If you do not agree to these Terms, do not use our Services.

## 2. Description of Services

NairaCloud provides cloud computing infrastructure including virtual machines, storage, networking, and related services ("Services") through our platform.

## 3. Account Registration

### 3.1 Eligibility
You must be at least 18 years old and have the legal capacity to enter into a binding contract.

### 3.2 Registration
You must provide accurate, current, and complete information during registration. You are responsible for maintaining the confidentiality of your account credentials.

### 3.3 Organizations
Accounts may be associated with organizations. Organization owners are responsible for all activity under their organization.

## 4. Acceptable Use

You agree not to use the Services for any unlawful or prohibited purpose. See our [Acceptable Use Policy](/legal/acceptable-use) for details.

## 5. Billing and Payments

### 5.1 Fees
You agree to pay all fees associated with your use of the Services. Fees are subject to change with 30 days' notice.

### 5.2 Billing Cycle
Services are billed monthly in advance. Usage-based services are billed in arrears.

### 5.3 Payment Methods
We accept payments via Paystack and other methods we may offer.

### 5.4 Late Payments
Accounts with overdue payments may be suspended after 14 days' notice.

### 5.5 Refunds
Refunds are provided at our discretion per our refund policy.

## 6. Intellectual Property

### 6.1 Our Rights
All rights, title, and interest in the Services (excluding your content) remain with NairaCloud.

### 6.2 Your Content
You retain ownership of your content. You grant us a license to host, store, and display your content as necessary to provide the Services.

### 6.3 Feedback
Any feedback you provide becomes our property.

## 7. Service Level Agreement

We strive to maintain 99.9% uptime. See our SLA for details on credits for downtime.

## 8. Suspension and Termination

### 8.1 By You
You may terminate your account at any time from your dashboard.

### 8.2 By Us
We may suspend or terminate your access for material breach, non-payment, or legal requirements.

### 8.3 Effect of Termination
Upon termination, your right to use the Services ceases. We will delete your data within 90 days unless legally required to retain it.

## 9. Disclaimers

THE SERVICES ARE PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND.

## 10. Limitation of Liability

TO THE MAXIMUM EXTENT PERMITTED BY LAW, NAIRACLOUD SHALL NOT BE LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES.

## 11. Indemnification

You agree to indemnify and hold NairaCloud harmless from claims arising from your use of the Services.

## 12. Governing Law

These Terms are governed by the laws of Nigeria.

## 13. Dispute Resolution

Disputes will be resolved through binding arbitration in Lagos, Nigeria.

## 14. Changes to Terms

We may modify these Terms at any time. Continued use constitutes acceptance.

## 15. Contact

For questions about these Terms, contact legal@nairacloud.xyz`;
  }

  private getDefaultPrivacy(): string {
    return `# Privacy Policy

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Introduction

NairaCloud ("we", "us", "our") respects your privacy. This Policy explains how we collect, use, and protect your information.

## 2. Information We Collect

### 2.1 Account Information
- Name, email, password (hashed)
- Organization details
- Billing information

### 2.2 Usage Data
- API requests, resource consumption
- Instance metadata, logs, metrics
- IP addresses, browser info

### 2.3 Communications
- Support tickets, emails
- Survey responses

### 2.4 Automated Data
- Cookies, tracking pixels
- Analytics (PostHog)

## 3. How We Use Your Information

- Provide and improve Services
- Billing and account management
- Security and fraud prevention
- Legal compliance
- Marketing (with consent)

## 4. Legal Basis (GDPR)

- Contract performance
- Legitimate interests
- Legal obligation
- Consent

## 5. Data Sharing

We do not sell your data. We share with:
- **Processors**: Cloud providers, payment processors, email services
- **Legal**: When required by law
- **Business transfers**: In case of merger/acquisition

## 6. International Transfers

Data may be processed outside Nigeria. We ensure adequate safeguards.

## 7. Data Retention

- Account data: Duration of account + 90 days
- Billing: 7 years (tax law)
- Logs: 13 months
- Analytics: 26 months

## 8. Your Rights

- Access, rectification, erasure
- Restriction, portability
- Object to processing
- Withdraw consent
- Lodge complaint with NDPC (Nigeria Data Protection Commission)

## 9. Security

Encryption at rest (AES-256), in transit (TLS 1.3), access controls, audits.

## 10. Children's Privacy

Services not intended for under 18. We don't knowingly collect children's data.

## 11. Changes

We'll notify you of material changes via email or dashboard.

## 12. Contact

Data Protection Officer: dpo@nairacloud.xyz
General: privacy@nairacloud.xyz`;
  }

  private getDefaultCookies(): string {
    return `# Cookie Policy

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. What Are Cookies

Small text files stored on your device when you visit our website.

## 2. Types We Use

### 2.1 Essential (Required)
- **nc_access**: Authentication token (httpOnly, secure, sameSite=lax)
- **nc_refresh**: Refresh token (httpOnly, secure, sameSite=lax)
- **nc_csrf**: CSRF protection (httpOnly, secure, sameSite=lax)

### 2.2 Analytics (Optional)
- **posthog**: Product analytics (with consent)

### 2.3 Preferences (Optional)
- Theme, language preferences

## 3. Cookie Details

| Name | Purpose | Duration | Type |
|------|---------|----------|------|
| nc_access | Session auth | 15 min | Essential |
| nc_refresh | Token refresh | 30 days | Essential |
| nc_csrf | CSRF protection | Session | Essential |
| posthog | Analytics | 1 year | Analytics |

## 4. Managing Cookies

- Browser settings to block/delete
- Cookie banner for optional cookies
- Disabling essential cookies breaks functionality

## 5. Third-Party Cookies

We don't use third-party advertising cookies.

## 6. Changes

Updates posted here with revised date.

## 7. Contact

cookies@nairacloud.xyz`;
  }

  private getDefaultAcceptableUse(): string {
    return `# Acceptable Use Policy

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Purpose

This Policy defines acceptable and prohibited uses of NairaCloud Services.

## 2. Prohibited Activities

### 2.1 Illegal Activities
- Copyright infringement, piracy
- Fraud, phishing, identity theft
- Distribution of malware, ransomware
- Illegal gambling, drug sales

### 2.2 Harmful Content
- Child sexual abuse material (CSAM)
- Terrorist content, extremist propaganda
- Hate speech, harassment, doxxing
- Non-consensual intimate imagery

### 2.3 Network Abuse
- DDoS attacks, botnet hosting
- Port scanning, vulnerability exploitation
- Spam, bulk unsolicited email
- Brute force, credential stuffing

### 2.4 Resource Abuse
- Crypto mining without approval
- Excessive resource consumption
- Bypassing quotas/limits

### 2.5 Reselling
Reselling Services requires written agreement.

## 3. Crypto Mining Policy

Cryptocurrency mining requires:
- Prior written approval
- Dedicated instances only
- Compliance with power/thermal limits

## 4. Content Responsibility

You are solely responsible for content on your instances. We don't pre-screen but will act on valid reports.

## 5. Reporting Abuse

Report to abuse@nairacloud.xyz or via dashboard. Include evidence.

## 6. Enforcement

We may:
- Suspend/terminate violating services
- Report to authorities
- Pursue legal remedies

## 7. Appeals

Email appeals@nairacloud.xyz within 14 days.

## 8. Changes

Updates effective upon posting.

## 9. Contact

abuse@nairacloud.xyz`;
  }

  private getDefaultDPA(): string {
    return `# Data Processing Agreement (DPA)

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Parties

**Controller**: Customer (you)
**Processor**: NairaCloud Technologies Limited

## 2. Definitions

Per GDPR Art. 4 and NDPR (Nigeria Data Protection Regulation).

## 3. Scope and Duration

Applies to personal data processed under the Terms. Duration: term of agreement + 90 days.

## 4. Nature and Purpose

Processing for: hosting, compute, storage, networking, monitoring, billing, support.

## 5. Categories of Data

- Contact, billing, account data
- Instance metadata, logs, metrics
- Support communications

## 6. Data Subjects

Customer employees, end users, website visitors.

## 7. Processor Obligations

### 7.1 Instructions
Process only on documented instructions.

### 7.2 Confidentiality
Personnel bound by confidentiality.

### 7.3 Security
Per Art. 32 GDPR: encryption, access controls, testing.

### 7.4 Subprocessors
List maintained at nairacloud.xyz/subprocessors. 30-day notice for changes. Right to object.

### 7.5 Data Subject Rights
Assist Controller with access, rectification, erasure, portability requests.

### 7.6 Breach Notification
Notify Controller within 48 hours of awareness.

### 7.7 Deletion/Return
Delete or return data at end of service (90-day grace period).

### 7.8 Audits
Allow audits with reasonable notice.

## 8. International Transfers

Standard Contractual Clauses (SCCs) for transfers outside Nigeria/EEA.

## 9. Liability

Per Terms of Use limitation of liability.

## 10. Governing Law

Laws of Nigeria. Jurisdiction: Lagos courts.

## 11. Contact

dpo@nairacloud.xyz

---

**EXHIBIT A: SUBPROCESSORS**

| Subprocessor | Purpose | Location | Safeguard |
|--------------|---------|----------|-----------|
| Paystack | Payments | Nigeria | Contract |
| SendGrid | Email | US | SCCs |
| PostHog | Analytics | US | SCCs |
| Cloud Providers | Infrastructure | Various | Contract |
| MongoDB Atlas | Database | Various | Contract |
| Redis Labs | Caching | Various | Contract |`;
  }
}
