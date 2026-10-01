# Privacy Policy

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Introduction

NairaCloud ("we", "us", "our") respects your privacy. This Policy explains how we collect, use, and protect your information in compliance with the EU General Data Protection Regulation (GDPR), the Nigeria Data Protection Regulation (NDPR), and applicable data protection laws.

**Data Controller**: NairaCloud Technologies Limited, Lagos, Nigeria
**Data Protection Officer**: dpo@nairacloud.xyz
**Representative in EU**: [To be appointed if required]

## 2. Information We Collect

### 2.1 Account Information
- Name, email, password (bcrypt hashed, never stored in plaintext)
- Organization details (name, address, tax ID)
- Billing information (processed by Paystack, we store only reference IDs)

### 2.2 Usage Data
- API requests, resource consumption (CPU, RAM, disk, network)
- Instance metadata, logs, metrics (via Prometheus/OpenTelemetry)
- IP addresses, browser info, device fingerprinting (fraud prevention)

### 2.3 Communications
- Support tickets, emails, chat transcripts
- Survey responses, feedback

### 2.4 Automated Data
- Cookies (see Cookie Policy)
- Analytics via PostHog (opt-in, pseudonymized)
- Security event logs (failed logins, API anomalies)

### 2.5 Special Category Data
We do not intentionally collect special category data (health, biometric, racial, political, religious, sexual orientation). If you upload such data to your instances, you are the Controller; we are the Processor.

## 3. How We Use Your Information (Lawful Bases)

| Purpose | Lawful Basis (GDPR Art. 6) | NDPR Basis |
|---------|---------------------------|------------|
| Service provision, authentication | Contract (6.1.b) | Contract |
| Billing, invoicing, tax compliance | Legal obligation (6.1.c) | Legal obligation |
| Security, fraud prevention, abuse detection | Legitimate interest (6.1.f) | Legitimate interest |
| Platform improvement, analytics | Consent (6.1.a) / Legitimate interest | Consent / Legitimate interest |
| Marketing communications | Consent (6.1.a) | Consent |
| Legal defense, regulatory compliance | Legal obligation (6.1.c) / Legitimate interest | Legal obligation |

## 4. Data Sharing

We do not sell your personal data. We share with:

### 4.1 Subprocessors (Data Processors)
| Subprocessor | Purpose | Location | Safeguard |
|--------------|---------|----------|-----------|
| Paystack | Payment processing | Nigeria | Contract + NDPR |
| SendGrid (Twilio) | Transactional email | US | SCCs + UK Addendum |
| PostHog | Product analytics | US | SCCs + UK Addendum |
| MongoDB Atlas | Database hosting | EU/US/NG | SCCs + Contract |
| Redis Labs | Caching, sessions | EU/US | SCCs + Contract |
| Cloud Providers (Contabo, InterServer, etc.) | Infrastructure | Various | Contract + SCCs |
| Sentry | Error tracking | US | SCCs + Contract |

Full list: nairacloud.xyz/subprocessors. 30-day notice for new subprocessors; right to object.

### 4.2 Legal & Regulatory
- Law enforcement with valid legal process
- Tax authorities (FIRS, etc.) per Nigerian law
- Courts, tribunals

### 4.3 Business Transfers
In merger, acquisition, or asset sale, data transfers subject to confidentiality and this Policy.

## 5. International Transfers

Data may be processed outside Nigeria/EEA. Safeguards:
- **Standard Contractual Clauses (SCCs)** 2021/914 + UK Addendum
- **Adequacy decisions** where applicable
- **Binding Corporate Rules** (in progress)
- **Supplementary measures** (encryption, pseudonymization) per EDPB recommendations

Transfer Impact Assessments conducted for high-risk transfers.

## 6. Data Retention & Deletion

| Data Category | Retention Period | Basis |
|---------------|------------------|-------|
| Account/profile data | Account lifetime + 90 days | Contract, legitimate interest |
| Billing, invoices, tax records | 7 years | Legal obligation (FIRS, CIT Act) |
| Authentication logs (success/failed) | 13 months | Security, legitimate interest |
| API access logs, audit logs | 13 months | Security, compliance |
| Support tickets, communications | 3 years after closure | Contract, legal defense |
| Analytics events (PostHog) | 26 months | Consent, legitimate interest |
| Security incident records | 7 years | Legal obligation, defense |
| Deleted instance data | 30 days (recovery) then purge | Contract |
| Backups | 90 days (rolling) | Availability, integrity |

**Deletion**: Secure erasure (NIST SP 800-88) or cryptographic erasure. Confirmation on request.

## 7. Your Rights (GDPR Arts. 15-22, NDPR Sec. 3.1)

| Right | How to Exercise |
|-------|-----------------|
| **Access** (Art. 15) | Dashboard → Settings → Data Export; or email dpo@nairacloud.xyz |
| **Rectification** (Art. 16) | Dashboard → Profile; or email |
| **Erasure / Right to be Forgotten** (Art. 17) | Dashboard → Delete Account; or email (subject to legal holds) |
| **Restriction** (Art. 18) | Email dpo@nairacloud.xyz |
| **Portability** (Art. 20) | Dashboard → Data Export (JSON/CSV); API available |
| **Object to Processing** (Art. 21) | Email (marketing: unsubscribe link; analytics: dashboard toggle) |
| **Automated Decision-Making** (Art. 22) | Not used for significant decisions without human review |
| **Withdraw Consent** (Art. 7.3) | Dashboard → Privacy Settings; or email |

**Response Time**: Within 30 days (GDPR), extendable to 60 days for complex requests. No fee unless manifestly unfounded/excessive.

**Complaints**: Nigeria Data Protection Commission (NDPC) — ndpc.gov.ng | EU: your national DPA.

## 8. Security Measures (GDPR Art. 32, ISO 27001 Annex A)

### 8.1 Technical
- **Encryption at rest**: AES-256 (LUKS, MongoDB encryption, Redis TLS)
- **Encryption in transit**: TLS 1.3 (all APIs, dashboards, inter-service mTLS)
- **Key management**: HashiCorp Vault, automatic rotation
- **Access controls**: RBAC, least privilege, MFA enforced for staff
- **Network segmentation**: VPCs, security groups, zero-trust (Tailscale)
- **Vulnerability management**: Automated scanning (Trivy, Dependabot), patching SLA < 30 days (critical < 72h)
- **Logging & monitoring**: Centralized (Loki, Prometheus, Grafana), SIEM rules, 13-month retention
- **Backup & recovery**: Daily encrypted backups, tested quarterly, RPO 24h / RTO 4h

### 8.2 Organizational
- **Security policies**: ISO 27001-aligned (Access Control, Incident Management, Business Continuity, Supplier Management)
- **Staff training**: Annual security awareness, phishing simulations
- **Background checks**: For personnel with production access
- **Incident response**: 24/7 on-call, 1-hour acknowledgment, 72-hour breach notification (GDPR Art. 33)
- **Penetration testing**: Annual third-party, plus bug bounty (HackerOne)
- **SOC 2 Type II**: Audit in progress (target H1 2025)

### 8.3 Physical (via providers)
- Providers with SOC 2 Type II, ISO 27001, PCI DSS certifications
- Geographic redundancy (multi-AZ, multi-region)

## 9. Data Protection Impact Assessments (DPIAs)

Conducted for:
- New processing operations likely high risk (Art. 35)
- Systematic monitoring, large-scale special data, new technologies
- DPIA register maintained, available to supervisory authority on request

## 10. Records of Processing Activities (ROPA)

Maintained per GDPR Art. 30, NDPR Sec. 3.1.5. Available to DPA on request.

## 11. Children's Privacy

Services not intended for under 18. We don't knowingly collect children's data. If discovered, we delete immediately.

## 12. Automated Decision-Making & Profiling

- **Fraud scoring**: Automated (login risk, signup risk) with human review for account actions
- **Resource scheduling**: Algorithmic (no personal data)
- **No** solely automated decisions with legal/significant effects (Art. 22)

## 13. Cookie Policy

See separate [Cookie Policy](/legal/cookies).

## 14. Changes

Material changes: 30-day notice via email + dashboard banner. Version history at nairacloud.xyz/legal/history.

## 15. Contact

**Data Protection Officer**: dpo@nairacloud.xyz
**Privacy Team**: privacy@nairacloud.xyz
**Postal**: NairaCloud Technologies Ltd, [Address], Lagos, Nigeria
**NDPC Registration**: [Registration Number]