# Data Processing Agreement (DPA)

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Parties

**Controller**: Customer (you), as identified in the Order Form or Account
**Processor**: NairaCloud Technologies Limited, incorporated in Nigeria, registered address [Address], Lagos, Nigeria ("NairaCloud", "we", "us")

## 2. Definitions

Terms defined in GDPR Art. 4, NDPR Sec. 1.3, and the Agreement apply. Key terms:
- **"Personal Data"**: Any information relating to an identified or identifiable natural person
- **"Processing"**: Any operation on Personal Data
- **"Subprocessor"**: Third party engaged by Processor to process Personal Data
- **"Security Incident"**: Breach of security leading to accidental/unlawful destruction, loss, alteration, unauthorized disclosure/access
- **"Services"**: Cloud infrastructure services per the Agreement
- **"Agreement"**: Terms of Use + Order Form + this DPA + SLAs

## 3. Scope and Duration

### 3.1 Scope
Applies to all Personal Data processed by Processor on behalf of Controller in connection with the Services.

### 3.2 Duration
Term of Agreement + 90 days post-termination (grace period for data export/deletion).

### 3.3 Territorial Scope
Processing occurs in Nigeria, EU, US, and other locations where Subprocessors operate (see Exhibit A).

## 4. Nature and Purpose of Processing

Processor processes Personal Data for:
- **Hosting & Compute**: Running Customer instances, containers, workloads
- **Storage**: Block, object, backup storage
- **Networking**: VPCs, load balancing, DNS, CDN
- **Monitoring & Observability**: Metrics, logs, traces, alerting
- **Billing & Invoicing**: Usage calculation, payment processing, tax compliance
- **Support & Operations**: Ticket handling, incident response, maintenance
- **Security & Fraud Prevention**: Authentication, authorization, anomaly detection, abuse mitigation
- **Platform Improvement**: Aggregated, pseudonymized analytics (opt-in)

## 5. Categories of Personal Data

| Category | Examples |
|----------|----------|
| Identity Data | Name, email, username, SSH keys, API keys |
| Contact Data | Address, phone, organization details |
| Billing Data | Payment references, invoice history, tax IDs (no full card numbers) |
| Authentication Data | Hashed passwords, MFA secrets, session tokens, audit logs |
| Technical Data | IP addresses, instance metadata, resource usage, logs, metrics |
| Communications | Support tickets, emails, chat transcripts |
| Location Data | Datacenter region selection (no precise geolocation) |

**Special Category Data (GDPR Art. 9)**: Not processed by Processor unless Controller uploads to instances (Controller remains Controller for such data).

## 6. Categories of Data Subjects

- Controller's employees, contractors, agents
- Controller's customers, end users, website visitors
- Trial users, prospects
- Support requestors

## 7. Processor Obligations

### 7.1 Processing Instructions (GDPR Art. 28.3.a, NDPR Sec. 2.6)
Processor shall:
- Process Personal Data only on documented instructions from Controller (this DPA + Agreement + Controller's lawful commands via dashboard/API)
- Not use Personal Data for Processor's own purposes
- Inform Controller if instruction infringes GDPR/NDPR/other laws
- Reject unlawful government access requests where legally permissible

### 7.2 Confidentiality (GDPR Art. 28.3.b)
- All personnel authorized to process Personal Data bound by written confidentiality obligations
- Access on need-to-know basis, least privilege
- Annual confidentiality acknowledgments

### 7.3 Security of Processing (GDPR Art. 28.3.c, Art. 32, ISO 27001 Annex A, NDPR Sec. 2.6)

#### Technical Measures
| Control | Implementation | Standard Reference |
|---------|----------------|-------------------|
| Encryption at rest | AES-256 (LUKS, MongoDB Encryption, Redis TLS, S3 SSE) | ISO 27001 A.10.1, SOC 2 CC6.1 |
| Encryption in transit | TLS 1.3 (all APIs, mTLS inter-service, WireGuard mesh) | ISO 27001 A.13.1, SOC 2 CC6.1 |
| Key Management | HashiCorp Vault, auto-rotation 90 days, HSM-backed | ISO 27001 A.10.1, PCI DSS 3.5 |
| Access Control | RBAC, ABAC, MFA (TOTP/WebAuthn), PAM, just-in-time access | ISO 27001 A.9, SOC 2 CC6.1 |
| Network Security | VPC isolation, security groups, egress filtering, DDoS protection | ISO 27001 A.13.1 |
| Vulnerability Mgmt | Trivy/Dependabot scanning, patching SLA: Critical 72h, High 14d, Medium 30d | ISO 27001 A.12.6, SOC 2 CC7.1 |
| Logging & Monitoring | Centralized (Loki, Prometheus, Grafana, Sentry), SIEM rules, 13-mo retention | ISO 27001 A.12.4, SOC 2 CC7.2 |
| Backup & Recovery | Daily encrypted backups, cross-region, quarterly restore tests, RPO 24h/RTO 4h | ISO 27001 A.12.3, A.17.1 |
| Endpoint Security | MDM, disk encryption, auto-lock, remote wipe | ISO 27001 A.11.2 |
| Secure Development | SDLC with SAST/DAST/SCA, code review, threat modeling | ISO 27001 A.14.2, SOC 2 CC8.1 |

#### Organizational Measures
- **Policies**: Information Security, Access Control, Incident Response, Business Continuity, Supplier Management, Acceptable Use, Data Classification, Encryption, Mobile Device, Remote Work
- **Certifications**: Providers with SOC 2 Type II, ISO 27001, PCI DSS (where applicable). NairaCloud SOC 2 Type II audit in progress (target H1 2025)
- **Training**: Annual security awareness, secure coding, phishing simulations, role-based training
- **Background Checks**: For personnel with production/data access (per local law)
- **Incident Response**: 24/7 on-call, 1-hour acknowledgment, 4-hour containment target, 72-hour breach notification to Controller (GDPR Art. 33), post-mortem within 14 days
- **Penetration Testing**: Annual third-party (CREST/OSCP), continuous bug bounty (HackerOne), remediation SLA per severity
- **Internal Audits**: Quarterly control testing, annual management review

#### Physical Security (via Subprocessors)
- Data centers: SOC 2 Type II, ISO 27001, Tier III/IV, biometric access, 24/7 guards, CCTV 90-day retention
- Geographic redundancy: Multi-AZ, multi-region failover

### 7.4 Subprocessors (GDPR Art. 28.2, 28.4, NDPR Sec. 2.6)

#### 7.4.1 General Authorization
Controller generally authorizes Subprocessors listed in Exhibit A.

#### 7.4.2 New Subprocessors
- 30-day written notice before onboarding
- Controller may object within 14 days (good faith commercial reason)
- If objection unresolved, Controller may terminate affected Services (no penalty)

#### 7.4.3 Subprocessor Agreements
Written contracts imposing equivalent obligations (GDPR Art. 28.3-4), including:
- Processing only per Controller instructions
- Confidentiality
- Security measures
- Sub-subprocessor flow-down
- Data subject rights assistance
- Breach notification
- Deletion/return
- Audit rights

#### 7.4.4 Liability
Processor remains fully liable for Subprocessor acts/omissions (GDPR Art. 28.4).

### 7.5 Data Subject Rights Assistance (GDPR Arts. 12-23, NDPR Sec. 3.1)

Processor shall, at Controller's request and expense:
- Provide access to Personal Data
- Rectify, erase, restrict processing
- Provide data in structured, commonly used, machine-readable format (JSON/CSV)
- Assist with objection to processing, automated decision-making
- **Response**: Within 10 business days of Controller request
- **Tools**: Dashboard self-service (Data Export, Delete Account), API endpoints, manual support for complex requests

### 7.6 Security Incident / Breach Notification (GDPR Art. 33-34, NDPR Sec. 2.10)

- **Notification**: Without undue delay, max 48 hours after awareness
- **Content**: Nature, categories/approx. number of data subjects/records, likely consequences, measures taken/proposed, DPO contact
- **Coordination**: Processor assists Controller with DPA/Supervisory Authority notification (Art. 33) and data subject notification (Art. 34)
- **Logs**: Incident response logs retained 7 years

### 7.7 Deletion or Return of Data (GDPR Art. 28.3.g, Art. 17)

- **On termination**: Delete or return all Personal Data within 90 days (grace period for Controller export)
- **Backup deletion**: Within 90 days (rolling backup cycle)
- **Certification**: Written confirmation of deletion on request
- **Legal holds**: Preserve data subject to legal hold; notify Controller

### 7.8 Audit Rights (GDPR Art. 28.3.h, ISO 27001 A.18.2, SOC 2 CC9.1)

- **Self-assessment**: Annual SOC 2 Type II report (when available), ISO 27001 certificate, penetration test summary, Subprocessor list
- **On-site/Remote Audit**: Once per year, 30 days' notice, business hours, reasonable scope, Controller bears cost unless material non-compliance found
- **Third-party audit**: Processor may require NDA, reasonable restrictions (security, other customers' data)
- **Regulator audit**: Full cooperation with Supervisory Authority/NDPC

### 7.9 Data Protection Impact Assessment (DPIA) (GDPR Art. 35)

- Processor conducts DPIAs for new/high-risk processing
- Shares summary with Controller on request
- Consults Supervisory Authority where required

### 7.10 Records of Processing Activities (ROPA) (GDPR Art. 30, NDPR Sec. 3.1.5)

- Processor maintains ROPA for Controller processing
- Available to Supervisory Authority/NDPC on request
- Controller may request relevant extracts

## 8. International Transfers (GDPR Ch. V, NDPR Sec. 2.11)

### 8.1 Transfer Mechanisms
| Destination | Mechanism |
|-------------|-----------|
| EEA → Nigeria | SCCs 2021/914 + Supplementary Measures |
| EEA → US | SCCs 2021/914 + UK Addendum + Supplementary Measures (PostHog, SendGrid, Sentry) |
| Nigeria → EEA | Adequacy (not applicable), SCCs |
| Other | SCCs + Supplementary Measures per EDPB Rec. 01/2020 |

### 8.2 Supplementary Measures
- Encryption in transit (TLS 1.3) + at rest (AES-256, Processor controls keys)
- Pseudonymization where feasible
- Organizational: contractual, technical, procedural controls
- No government access beyond lawful process (transparency reports annually)

### 8.3 Transfer Impact Assessments (TIAs)
Conducted for all third-country transfers. Updated annually or on legal change.

## 9. Liability (GDPR Art. 82)

- Each Party liable for own GDPR/NDPR violations
- Processor liability limited per Agreement's Limitation of Liability clause
- No exclusion of liability for fraud, willful misconduct, data subject rights
- Controller indemnifies Processor for Controller's instruction violations

## 10. Governing Law and Dispute Resolution

- **Governing Law**: Federal Republic of Nigeria
- **Jurisdiction**: Lagos State courts (exclusive)
- **Alternative**: Mediation (Lagos Court of Arbitration) before litigation
- **GDPR/NDPR**: Data subjects may sue in their habitual residence (Art. 79 GDPR)

## 11. General

- **Entire Agreement**: This DPA + Agreement = full understanding
- **Amendments**: Written, signed (electronic accepted)
- **Severability**: Invalid provisions severed, remainder enforced
- **Assignment**: Neither Party without consent (not unreasonably withheld); except affiliates, acquirers
- **Notices**: Email to DPO/controller email on file; deemed received on send
- **Language**: English controls

## 12. Contact

**NairaCloud DPO**: dpo@nairacloud.xyz
**Controller DPO**: [Controller to provide]

---

## EXHIBIT A: SUBPROCESSORS (Current as of January 2024)

| Subprocessor | Purpose | Legal Entity | Location | Transfer Mechanism | Certifications |
|--------------|---------|--------------|----------|-------------------|----------------|
| Paystack | Payment processing | Paystack Technology Nigeria Ltd | Nigeria (NG) | Local law + Contract | PCI DSS Level 1, ISO 27001 |
| SendGrid (Twilio) | Transactional email | Twilio Inc. | US | SCCs + UK Addendum | SOC 2 Type II, ISO 27001, PCI DSS |
| PostHog | Product analytics | PostHog Inc. | US | SCCs + UK Addendum | SOC 2 Type II, ISO 27001 |
| MongoDB Atlas | Managed database | MongoDB Inc. | EU (Frankfurt), US, NG | SCCs + Contract | SOC 2 Type II, ISO 27001, HIPAA |
| Redis Labs (Redis Cloud) | Caching, sessions | Redis Ltd. | EU (Frankfurt), US | SCCs + Contract | SOC 2 Type II, ISO 27001 |
| Contabo | Compute, storage | Contabo GmbH | Germany (DE) | Contract (EU) | ISO 27001, PCI DSS |
| InterServer | Compute, storage | InterServer Inc. | US (NJ, CA) | SCCs + Contract | SOC 2 Type II |
| Sentry | Error tracking | Functional Software Inc. | US | SCCs + Contract | SOC 2 Type II, ISO 27001 |
| Grafana Cloud | Metrics, logs, traces | Grafana Labs | US, EU | SCCs + Contract | SOC 2 Type II |
| Tailscale | Zero-trust networking | Tailscale Inc. | US | SCCs + Contract | SOC 2 Type II |
| HashiCorp Cloud (Vault) | Secrets management | HashiCorp Inc. | US, EU | SCCs + Contract | SOC 2 Type II, ISO 27001 |

**Subprocessor updates**: nairacloud.xyz/subprocessors (30-day notice via email + dashboard)

---

## EXHIBIT B: TECHNICAL AND ORGANIZATIONAL MEASURES (TOMs) SUMMARY

| Domain | Measures |
|--------|----------|
| **Access Control** | RBAC, MFA, JIT access, quarterly access reviews, automated offboarding |
| **Asset Management** | CMDB, encrypted disks, approved software list, vulnerability scanning |
| **Business Continuity** | Multi-AZ deployment, daily backups, DR plan tested quarterly, RTO 4h/RPO 24h |
| **Change Management** | GitOps, PR reviews, CI/CD gates, canary deployments, rollback < 5 min |
| **Cryptography** | TLS 1.3 everywhere, AES-256 at rest, Vault-managed keys, cert automation (Let's Encrypt/ACME) |
| **HR Security** | Background checks, NDAs, annual training, phishing tests, disciplinary process |
| **Incident Management** | 24/7 on-call, runbooks, severity classification, 72h breach notification, post-mortems |
| **Logging & Monitoring** | Centralized (Loki/Prometheus/Grafana), 13-mo retention, SIEM alerts, audit trails |
| **Network Security** | VPC segmentation, security groups, WAF, DDoS protection, mTLS mesh (Tailscale) |
| **Physical Security** | Via providers: SOC 2/ISO 27001 DCs, biometric, 24/7 guards, CCTV |
| **Supplier Management** | Vendor risk assessments, DPA flow-down, annual reviews, termination clauses |
| **Vulnerability Mgmt** | Automated scanning (Trivy, Dependabot, Snyk), patching SLAs, pen tests, bug bounty |

---

## EXHIBIT C: DATA SUBJECT RIGHTS PROCEDURES

| Right | Processor Procedure | SLA |
|-------|---------------------|-----|
| Access (Art. 15) | Dashboard export (JSON/CSV) or API `/v1/user/data-export` | 10 business days |
| Rectification (Art. 16) | Dashboard profile edit or API PATCH `/v1/user` | 5 business days |
| Erasure (Art. 17) | Dashboard "Delete Account" or API DELETE `/v1/user` (soft delete 30d, then purge) | 30 days |
| Restriction (Art. 18) | Flag account, suspend processing (retain data) | 10 business days |
| Portability (Art. 20) | Dashboard export + API (machine-readable) | 10 business days |
| Objection (Art. 21) | Analytics opt-out via dashboard; marketing unsubscribe | Immediate (analytics) / 5 days (marketing) |
| Automated Decision (Art. 22) | Not applicable (no solely automated significant decisions) | N/A |

---

## EXHIBIT D: SECURITY INCIDENT NOTIFICATION TEMPLATE

**To**: Controller DPO / Security Contact
**From**: NairaCloud Security Team
**Date**: [Timestamp]
**Classification**: CONFIDENTIAL

1. **Incident ID**: INC-[YYYYMMDD]-[NNN]
2. **Discovery Date/Time**: [UTC]
3. **Description**: [What happened, how discovered]
4. **Personal Data Affected**: [Categories, approx. count, data subjects]
5. **Likely Consequences**: [Risk assessment]
6. **Measures Taken**: [Containment, eradication, recovery]
7. **Measures Proposed**: [Remediation, prevention]
8. **DPO Contact**: dpo@nairacloud.xyz / +234-XXX-XXXXXX
9. **Next Update**: [Date/Time]

---

*This DPA incorporates by reference the Standard Contractual Clauses (EU) 2021/914 for Controller-to-Processor transfers, as amended by the UK Addendum. In case of conflict, this DPA prevails.*