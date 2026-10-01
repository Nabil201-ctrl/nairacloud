# Acceptable Use Policy

**Last Updated: January 15, 2024**
**Version: 1.0.0**

## 1. Purpose

This Policy defines acceptable and prohibited uses of NairaCloud Services. It applies to all customers, users, trial accounts, and any party accessing our infrastructure. Violation may result in suspension, termination, and legal action.

**Incorporated by reference**: Terms of Use, Privacy Policy, DPA, SLA.

## 2. Prohibited Activities

### 2.1 Illegal Activities
- **Copyright/Trademark Infringement**: Hosting/distributing pirated software, media, counterfeit goods, unauthorized streams
- **Fraud & Financial Crime**: Phishing, carding, investment scams, money laundering, Ponzi schemes, BEC (Business Email Compromise)
- **Identity Theft**: Credential harvesting, synthetic identity creation, PII trafficking
- **Malware/Ransomware**: Hosting C2 servers, payload distribution, exploit kits, ransomware-as-a-service
- **Illegal Goods/Services**: Drugs, weapons, counterfeit documents, endangered species, human trafficking
- **Gambling**: Unlicensed online gambling, sports betting, casinos (per Nigerian/Nigerian State laws)
- **Sanctions Evasion**: Transactions with sanctioned entities/countries (UN, EU, US OFAC, UK, NG lists)

### 2.2 Harmful Content (Zero Tolerance)
| Category | Examples | Action |
|----------|----------|--------|
| **CSAM / CSEM** | Child sexual abuse material, sexualized minors | Immediate termination, NCMEC/LE report, preservation per law |
| **Terrorism/Extremism** | Propaganda, recruitment, training materials, funding | Immediate termination, authorities notification |
| **Hate Speech** | Incitement to violence/discrimination based on protected characteristics | Suspension, content removal, repeat = termination |
| **Harassment/Doxxing** | Targeted abuse, stalking, publishing private info | Suspension, content removal |
| **Non-Consensual Intimate Imagery (NCII)** | Revenge porn, deepfake porn | Immediate removal, termination |
| **Self-Harm Promotion** | Suicide/self-harm encouragement, pro-ana/mia | Removal, wellness resources, escalation |
| **Violent Content** | Real-world violence, gore, snuff (not fictional/gaming) | Contextual review, likely removal |

### 2.3 Network & Infrastructure Abuse
- **DDoS**: Launching, participating, reflecting/amplifying (DNS, NTP, memcached, CLDAP)
- **Botnet Hosting**: C2 infrastructure, zombie networks, malware distribution
- **Scanning/Recon**: Unauthorized port scanning, vulnerability scanning, credential stuffing, directory traversal
- **Exploitation**: Exploiting vulnerabilities (CVEs) on our or third-party infrastructure
- **Spam/Unsolicited Communications**: Bulk email (SMTP), SMS, messaging, social media spam
- **Brute Force / Credential Stuffing**: Against our auth or third parties
- **Traffic Manipulation**: IP spoofing, BGP hijacking, route leaks, amplification attacks
- **Cryptojacking**: Unauthorized mining on compromised instances

### 2.4 Resource Abuse
- **Unauthorized Crypto Mining**: Any mining without prior written approval (see §3)
- **Excessive Consumption**: Sustained > 90% CPU/RAM/network without workload justification; impacts shared infrastructure
- **Quota Bypassing**: Creating multiple accounts/instances to circumvent limits
- **Resource Hoarding**: Idle instances consuming reserved capacity; auto-stop after 7 days inactivity (configurable)
- **Storage Abuse**: Using block/object storage for non-active workloads (archival only on cold tier)
- **API Abuse**: Excessive calls, scraping, automation beyond fair use (rate limits apply)

### 2.5 Reselling & Unauthorized Redistribution
Reselling NairaCloud Services (VMs, storage, bandwidth, IPs) requires:
- **Written Reseller Agreement** (contact sales@nairacloud.xyz)
- **Compliance Program**: KYC on your customers, abuse forwarding, billing responsibility
- **Branding**: No "white-label" without agreement; "Powered by NairaCloud" attribution required

Unauthorized reselling = immediate termination + liability for damages.

### 2.6 Email & Communication Abuse
- **Open Relays**: Running unauthenticated SMTP relays
- **Bulk Mail**: > 500 emails/hour without approved sending reputation (use SendGrid, etc.)
- **Phishing/Spam Hosting**: Landing pages, form handlers, redirectors
- **List Rental/Sale**: Using our IPs for third-party list mailing

### 2.7 Proxy/VPN/Anonymizer Services
Hosting public VPNs, proxies (SOCKS, HTTP, Shadowsocks, WireGuard), Tor exit nodes, or anonymizers requires:
- Written approval
- Logging (connection metadata, not content) per Nigerian law
- Abuse contact published
- No criminal facilitation

### 2.8 High-Risk Workloads (Require Approval)
| Workflow | Requirements |
|----------|--------------|
| **Crypto Mining** | §3 below |
| **AI/ML Training (Large)** | Dedicated GPU nodes, power/cooling confirmation |
| **HPC/Scientific Compute** | Resource reservation, checkpointing |
| **Financial Services** | PCI DSS scope review, enhanced logging |
| **Healthcare/PHI** | BAA required, encryption, audit logging |
| **Government/Defense** | Sovereign cloud option, data residency |

## 3. Cryptocurrency Mining Policy

### 3.1 General Rule
**All cryptocurrency mining (PoW, PoS validators, staking nodes, DeFi bots) requires prior written approval.** Unauthorized mining = AUP violation.

### 3.2 Approval Process
1. Request via Dashboard → Support → "Mining Approval" or email mining@nairacloud.xyz
2. Provide: Coin/algorithm, expected hashrate, power draw, instance types, duration
3. We assess: Power capacity, thermal impact, noise, network, regulatory
4. Approval = specific instance types, regions, power limits, monitoring

### 3.3 Approved Mining Conditions
- **Dedicated instances only** (no shared/cpu-burstable)
- **Power limit enforced** via hypervisor (e.g., 80% TDP)
- **Monitoring**: We monitor temperature, power, hash rate anomalies
- **Compliance**: No sanctioned pools, KYC on pool payouts
- **Termination**: 24-hour notice for policy violation; immediate for safety

### 3.4 Staking/Validators (PoS)
- Generally permitted on approved instances
- Must not degrade host/node performance
- Slashing risk = your responsibility

### 3.5 Prohibited
- Mining on shared/burstable instances
- Mining malware, cryptojacking scripts
- Mining pools open to public (unless approved reseller)
- Evading detection (rootkits, process hiding)

## 4. Content Responsibility

### 4.1 Your Responsibility
You are **solely responsible** for all content hosted, transmitted, or processed on your instances. This includes:
- Applications, data, databases, logs
- User-generated content on your platforms
- Third-party software you install
- Configurations, scripts, containers

### 4.2 No Pre-Screening
We do not monitor or pre-screen your content. We act on:
- Valid legal notices (court orders, takedown requests)
- Abuse reports with evidence
- Automated detection (malware signatures, CSAM hashes, spam signals)
- Security incidents

### 4.3 DMCA / Copyright Takedown
- Designated Agent: copyright@nairacloud.xyz
- Process: DMCA 512(c) + Nigerian Copyright Act 2022
- Counter-notification: Restored after 10 business days unless lawsuit filed
- Repeat infringers: Account termination (3 strikes)

### 4.4 CSAM Detection
We implement:
- Hash matching (NCMEC, Project Arachnid)
- ML classifiers (optional, opt-in)
- Mandatory reporting to NCMEC + Nigerian Police (Cybercrime Unit)

## 5. Reporting Abuse

### 5.1 Channels
- **Email**: abuse@nairacloud.xyz (PGP key: nairacloud.xyz/pgp)
- **Dashboard**: Support → Report Abuse
- **API**: `POST /v1/abuse/reports` (authenticated)
- **Emergency**: +234-XXX-XXXXXX (24/7 security on-call)

### 5.2 Required Information
- Your contact info
- Target IP/instance/URL
- Timestamp (UTC)
- Evidence (logs, headers, screenshots, pcap)
- Abuse type (see §2 categories)

### 5.3 Response SLA
| Severity | Acknowledgment | Action |
|----------|----------------|--------|
| Critical (CSAM, active DDoS, active breach) | 1 hour | Immediate mitigation |
| High (malware, phishing, spam) | 4 hours | 24 hours |
| Medium (scanning, policy violation) | 24 hours | 72 hours |
| Low (general complaint) | 48 hours | 7 days |

### 5.4 False Reports
Knowingly false abuse reports = your account termination + liability.

## 6. Enforcement Actions

### 6.1 Graduated Response (Non-Critical)
1. **Warning**: Email + dashboard notice, 48h to cure
2. **Rate Limiting / Quarantine**: Restrict network, suspend specific instance
3. **Suspension**: Full service suspension, data preserved
4. **Termination**: Account closure, data deletion per DPA

### 6.2 Immediate Action (Critical)
- CSAM, terrorism, active DDoS, active breach, court order
- **No prior notice**
- Service suspended, data preserved for authorities
- Account terminated after investigation

### 6.3 Network-Level Mitigations
- Null-route offending IP
- Block port/protocol at edge
- Rate-limit tenant
- Sinkhole malicious domains

### 6.4 Authority Cooperation
- Nigerian Police (NPF-NCCC), EFCC, NDPC
- INTERPOL, foreign LE via MLAT
- Court orders, subpoenas — compliance per law
- Transparency report: annually (requests received, complied, rejected)

## 7. Appeals

### 7.1 Process
- Email: appeals@nairacloud.xyz within **14 days** of action
- Include: Account ID, action taken, grounds for appeal, evidence
- Reviewed by: Security + Legal (independent of enforcement team)

### 7.2 Timeline
- Acknowledgment: 2 business days
- Decision: 10 business days (extendable to 30 for complex)
- Outcome: Upheld, Modified, Reversed

### 7.3 Escalation
- Dissatisfied → Mediation (LCA) per Terms §14
- Data subject rights: DPO (dpo@nairacloud.xyz) or NDPC

## 8. Compliance & Regulatory References

| Regulation | Relevance |
|------------|-----------|
| **Nigerian Cybercrimes Act 2015** | Sec. 6-10 (unauthorized access, interference), Sec. 24 (abuse reporting) |
| **NDPR 2019** | Data processing principles, breach notification, lawful basis |
| **Nigerian Copyright Act 2022** | Takedown, ISP liability safe harbor |
| **GDPR Art. 6, 9, 32** | Lawful basis, special categories, security |
| **ePrivacy Directive** | Communication confidentiality, spam |
| **PCI DSS** | No cardholder data on instances unless SAQ D compliant |
| **UN/US/EU/UK Sanctions** | Screening, blocking prohibited parties |

## 9. Changes

Updates posted at nairacloud.xyz/legal/acceptable-use with revised date. Material changes: 14-day notice via email/dashboard. Continued use = acceptance.

## 10. Contact

**Abuse Reports**: abuse@nairacloud.xyz
**Appeals**: appeals@nairacloud.xyz
**Legal Requests**: legal@nairacloud.xyz (subpoenas, court orders)
**Copyright**: copyright@nairacloud.xyz
**Mining Approval**: mining@nairacloud.xyz
**Security Emergency**: +234-XXX-XXXXXX
**PGP**: nairacloud.xyz/pgp