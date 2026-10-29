# NairaCloud — Launch Legal, Licensing & Certification Requirements

**Prepared:** 21 October 2026
**Scope:** What is *actually* required to launch NairaCloud (Nigeria-first cloud infrastructure), and what is not.
**Status:** Research / decision-support. **Not legal advice.** Confirm the starred items with Nigerian counsel and a licensed Data Protection Compliance Organisation (DPCO) before launch.

---

## 0. Read this first

- This list is filtered. It contains what applies to NairaCloud's *current* model, not a generic "cloud company" list.
- Items are tagged:
  - **MUST** — legally required, or required by a payment/upstream provider to operate.
  - **CONDITIONAL** — only required if you add a specific feature (e.g. wallet withdrawals).
  - **NOT NEEDED** — commonly assumed but not applicable; do not spend money on these.
  - **EU** — only if you knowingly target EU users (GDPR).
- Fees and timelines are indicative and change; verify current amounts with the regulator.

---

## 1. What NairaCloud is (the facts that decide the requirements)

These facts drive every requirement below.

| Fact | Detail |
|---|---|
| Legal entity | NairaCloud Technologies Limited, Lagos, Nigeria (no RC number/TIN/registered address found in repo) |
| Product | Linux cloud servers / VMs with root SSH, provisioned via node agents (Docker/Incus) |
| Model conflict | PRD describes a managed PaaS + <!-- app marketplace -->; live product and legal docs describe IaaS/VPS — pick one |
| Billing | Naira in Nigeria, via Paystack; prepaid wallet + ledger |
| Wallet nature | Closed-loop prepaid service credits. No withdrawal, P2P transfer, payout, escrow or cash-out endpoints found |
| Infrastructure | Control plane hosted at Contabo (France); compute on Contabo / InterServer; MongoDB Atlas + Redis; data may leave Nigeria |
| Data role | Controller for account/billing data; processor for customer content |
| Data subjects | Account holders; no country gating at signup (technically global) |
| Compliance implemented | Email OTP only — **no KYC, sanctions/PEP screening or transaction monitoring found** |
| Abuse surface | Crypto mining, resellers, VPN/proxy, CSAM/abuse reporting |
| Internal status | `backend/docs/LAUNCH_CHECKLIST.md` = "late beta — not launch-ready" |

**Consequence:** NairaCloud is a Nigerian-registered, Nigeria-facing IaaS provider that relies on foreign third-party cloud and moves personal data across borders. That makes **NDPC data-protection registration**, **NITDA cloud registration**, **corporate/tax registration**, and **payment/wallet characterization** the core launch requirements. It does **not** make NairaCloud a telco, bank, or payment institution on current facts.

---

## 2. Bottom line — the short list

### MUST (before launch)

1. CAC incorporation — certificate, RC number, registered address. **\***
2. TIN (mandatory for every taxable person) + tax registration; settle VAT status.
3. NDPC registration as a Data Controller/Processor of Major Importance (DCPMI) + named DPO. **\***
4. NITDA cloud provider registration/certification (National Cloud Computing Guideline 2026 + National Cloud Technical Guideline, in force 1 Jan 2027). **\***
5. Consumer protection compliance (FCCPA) — fair terms, refunds, complaint handling.
6. Copyright designated agent + notice-and-takedown workflow.
7. Sanctions / PEP screening + risk-based KYC (at least for resellers / higher-risk customers). **\***
8. PCI DSS **SAQ A** scope confirmation (you never touch card data — Paystack does).
9. Publish the full legal pack: Terms, Privacy, DPA, AUP, Cookie Policy, SLA, Refund Policy, subprocessor list.

### CONDITIONAL (only if you add the feature)

- CBN licence (PSSP/MMO/PSB) — **only** if wallet balance becomes withdrawable, transferable, or holds third-party funds. **\***
- NCC licence — **only** if you sell connectivity, internet access, VPN, fibre or colocation. **\***
- NITDA Digital Infrastructure Assurance Registration — if you sell to government/regulated sectors.
- Data-centre Tier certification — only if you operate your own Nigerian data centre.

### NOT NEEDED (do not buy these yet)

- NCC ISP licence — not required for pure cloud hosting.
- CBN MMO/PSB/PSSP licence — not required while the wallet stays closed-loop prepaid credit.
- ISO 27001 / SOC 2 certification — voluntary; only to win enterprise/gov deals.
- PCI DSS merchant certification — SAQ A applies, handled via Paystack.
- Crypto / VASP licence — only relevant if you exchange or custody crypto (hosting miners is different).
- NITDA IT Project Clearance — that is for government ICT *projects*, not for running a CSP.
- Trademark registration — recommended, not a launch blocker.

### EU (only if you target EU users)

- GDPR Article 27 EU representative, SCCs + Transfer Impact Assessment, DPA, records, rights handling.

---

## 3. MUST — detailed requirements

### 3.1 Corporate (CAC)

- Incorporate at the Corporate Affairs Commission; obtain Certificate of Incorporation, **RC number**, and a **registered address** (legal notices currently have no serviceable address).
- File **annual returns** and keep the register current.
- **Why it matters:** you cannot lawfully sign contracts, hold a TIN, apply for most licences, or enforce your own Terms without a valid entity.

### 3.2 Tax (FIRS / Nigeria Revenue Service)

- **TIN is mandatory** for every taxable person, including non-residents deriving income from Nigeria. Registration alone is not conditional on size.
- **Companies Income Tax (CIT):**
  - *Small company* (gross turnover ≤ ₦50,000,000 and fixed assets ≤ ₦250,000,000): **0%**.
  - Otherwise **30%** (proposed to reduce to 25% by presidential order).
- **VAT:**
  - Standard rate **7.5%**.
  - *Small business* (gross turnover ≤ ₦100,000,000 and fixed assets ≤ ₦250,000,000): **exempt from charging VAT and from monthly VAT filings** (may opt in).
  - Businesses above the threshold must register, charge VAT, and file monthly returns.
  - Invoices currently have **no VAT line** — fix before selling to VAT-registered / business customers.
- **E-invoicing (phased, mandatory):** large taxpayers (> ₦5bn) live now; medium (₦1bn–₦5bn) go-live Jul 2026; small/emerging (< ₦1bn) 2027–2028. NairaCloud is not yet in scope but must plan for it.
- **Withholding tax** as applicable; **CBN trade e-invoicing** (> USD 10,000 imports/exports) is separate and not relevant to domestic sales.
- Sources: Nigeria Tax Act 2025 / Nigeria Tax Administration Act 2025; BDO and KPMG summaries (see §10).

### 3.3 Data protection (NDPA 2023 + NDPC GAID 2025)

| Obligation | Detail |
|---|---|
| Register as **DCPMI** | Data controllers/processors of "major importance" must register with NDPC. Cloud/e-commerce/service providers and processors of personal data of > 200 data subjects in 6 months are in scope. Reliance on third-party cloud + substantial cross-border flows are **Ultra-High Level (UHL)** factors. |
| **DPO** | A DCPMI must designate a Data Protection Officer (employee or contracted) — not just a mailbox. |
| **ROPA / DPIA** | Maintain Records of Processing Activities; run DPIAs for high-risk processing. |
| **Annual Compliance Audit Return (CAR)** | UHL/EHL must file by **31 March** each year through a licensed DPCO. OHL renews registration annually (CAR optional if < 200 data subjects). |
| **Breach notification** | Notify NDPC without undue delay (statutory window; commonly cited as 72 hours) and affected data subjects where high risk. |
| **Transfers** | Rely on adequacy determinations or appropriate safeguards (e.g. Standard Contractual Clauses); conduct Transfer Impact Assessments. |
| **Rights** | Access, rectification, erasure, portability, objection, consent withdrawal. |
| **Fees (indicative)** | UHL registration ≈ ₦250,000; UHL pays ≈ ₦5,000 per processor; confirm the exact category fee. |
| Sources | NDPA 2023; NDPC GAID 2025 & Updated Guidance Notice; Aluko & Oyebode analysis (see §10). |

**Category call:** on current facts NairaCloud is at least **Ordinary-High Level**, and plausibly **UHL/EHL** given third-party-cloud reliance and cross-border flows. Confirm with a DPCO.

### 3.4 NITDA cloud regime

- **National Cloud Computing Guideline 2026** and **National Cloud Technical Guideline 2026** (effective **1 January 2027**, enforcement **mandatory**) apply to Cloud Service Providers, data-centre operators and digital infrastructure providers operating in Nigeria — **whether or not** they serve government workloads.
- Registration/certification and assurance run through the **National Digital Infrastructure Assurance Framework (NDIAF)**.
- Facilities hosting regulated/government data must meet **Uptime Tier II/III** (or TIA-942 equivalents).
- A **Digital Infrastructure Assurance Registration** is required to list on the government National Digital Marketplace.
- Sources: NITDA NCCG/Signed PDFs (see §10).

### 3.5 Consumer protection (FCCPA)

- Clear, fair and non-misleading terms; transparent pricing; accessible complaint handling; refund policy honoured; no dark patterns.
- Nigeria's competition and consumer authority (FCCPC) has issued digital/e-commerce guidance — align checkout, cancellation and refund flows.
- Keep claims truthful (e.g. do not claim "NDPA/GDPR certified" or "Nigeria-only data residency" unless true).

### 3.6 Abuse, copyright & law enforcement

- Appoint a **designated copyright/takedown agent**, publish it, and run a notice-and-takedown + counter-notice workflow (Nigerian Copyright Act 2022).
- Maintain an **abuse handling** process (CSAM reporting, network abuse, sanctions evasion).
- Maintain a **law-enforcement request** process and publish an annual transparency report if you commit to one.

### 3.7 Payments

- Confirm **PCI DSS SAQ A** scope in writing with Paystack/acquirer (you never receive, store or process card data).
- Keep the wallet **strictly closed-loop** while unlicensed (see §4).
- Reconcile the ledger; fix the flagged double-spend / double-credit / amount-reconciliation risks before moving real money at scale.

### 3.8 Sanctions / AML-KYC

- Nigeria's AML/CFT regime applies to "financial institutions" and designated businesses; a pure cloud host is likely **not** a statutory reporting institution, but:
  - Upstream provider and payment terms may require screening.
  - Your own AUP/Terms promise sanctions screening — implement it or remove the claim.
- Minimum viable: sanctions/PEP screening on signup and payouts, risk-based KYB for resellers, documented approval workflow for crypto/VPN/high-risk workloads.
- **Confirm obligated-entity status with counsel.**

---

## 4. CONDITIONAL — trigger-based licences

### 4.1 CBN licence (payments)

- A **closed-loop** prepaid credit usable only to buy NairaCloud services is generally treated as service credit, **not** e-money — so no CBN licence.
- A **PSSP / MMO / PSB** licence becomes necessary if the wallet can be **withdrawn, transferred, redeemed, cashed out, or holds funds for third parties**. Only MMOs may legally hold customer funds under the CBN framework.
- Current design excludes P2P transfers and virtual accounts — **keep it that way** unless you license.
- **Get written CBN characterization from counsel before marketing a "wallet" as stored value.**

### 4.2 NCC licence (communications)

- Pure data-centre/cloud hosting does **not** require a dedicated NCC licence today.
- NCC licensing bites if you provide **internet access, connectivity, fibre, VPN, or infrastructure colocation** (Class licence ≈ ₦10,000 form fee; Individual ISP licence ₦500,000 + 5% admin).
- Keep the product as "cloud hosting" to stay outside NCC licensing.

### 4.3 Government / regulated-sector sales

- Register under **NDIAF / Digital Infrastructure Assurance Registration** and meet Tier II/III requirements.

### 4.4 Own data centre in Nigeria

- Additional NITDA/NDIAF certification and physical-security audit exposure.

---

## 5. NOT NEEDED — do not spend money on these now

| Item | Why it is not needed |
|---|---|
| NCC ISP licence | Only for selling connectivity/access, not cloud hosting |
| CBN MMO/PSB/PSSP | Only if wallet becomes redeemable/transferable/custodial |
| ISO 27001 / SOC 2 | Voluntary; commercial choice for enterprise/gov deals |
| PCI DSS merchant certification | SAQ A via Paystack; you store no card data |
| VASP / crypto licence | Only if exchanging or custodying crypto |
| NITDA IT Project Clearance | For government ICT projects, not for operating a CSP |
| Business/domain trademark | Recommended, not a launch blocker |

---

## 6. EU / GDPR (only if you target EU users)

- If you offer services to people in the EU or monitor their behaviour: **GDPR applies** even though you are in Nigeria.
- **Article 27 representative** in an EU Member State (unless exempt) — failure is a fine of up to €10m or 2% of turnover.
- **Transfer mechanisms:** SCCs + Transfer Impact Assessment; the DPA must reflect them.
- **Records of processing**, DSR handling, ePrivacy cookie consent, breach notification (72h to the lead DPA).
- If you do **not** target the EU, stop referencing GDPR compliance in marketing or actually comply — mixing the two creates legal exposure.

---

## 7. Policies & instruments you must have (not certificates)

- Terms of Use; Privacy Policy; Data Processing Agreement (DPA); Acceptable Use Policy (AUP); Cookie Policy; SLA; Refund Policy.
- Records of Processing Activities (ROPA); DPIA(s); breach-response runbook.
- Published **subprocessor list** with processing countries and transfer mechanism.
- KYC/AML & sanctions-screening policy; copyright takedown policy; abuse-handling runbook.
- Internal: security policy, access-control policy, incident-response plan.

**Repo gaps to close:** no RC/TIN/address published; no named DPO; no ROPA/DPIA artefacts; no sanctions/KYC tooling; invoices have no VAT line; PRD vs product description mismatch.

---

## 8. Launch sequence (recommended)

1. **CAC**: complete incorporation; publish RC + registered address. *(Foundational.)*
2. **FIRS/NRS**: obtain TIN; confirm CIT/VAT status; add VAT fields to invoices.
3. **NDPC**: pre-registration assessment → register as DCPMI; appoint DPO; build ROPA. *(Counsel/DPCO.)*
4. **Counsel memo**: NDPC category, CBN wallet characterization, NITDA applicability, VAT/e-invoicing.
5. **Controls**: sanctions/PEP screening, reseller KYB, abuse/copyright agent.
6. **NITDA**: begin NDIAF registration/certification ahead of 1 Jan 2027.
7. **Legal pack**: publish all policies; align PRD, terms and marketing to one product description.
8. **Payments**: confirm PCI SAQ A in writing with Paystack.
9. **EU decision**: either target the EU (add Art 27 rep + SCCs) or drop EU/GDPR claims.

---

## 9. Open questions for counsel

1. Is NairaCloud a DCPMI, and at which level (OHL / EHL / UHL)?
2. Does the closed-loop wallet avoid CBN licensing on these exact mechanics?
3. Does the NITDA National Cloud Technical Guideline apply to NairaCloud from 1 Jan 2027, and what is the minimum filing?
4. Is NairaCloud an "AML obligated" entity as a pure cloud host?
5. VAT: does NairaCloud fall under the small-business exemption, and what invoicing/e-invoicing applies?
6. If EU-targeting continues, what is the compliant Art 27 + SCCs setup?

---

## 10. References

- Nigeria Data Protection Act 2023 — https://placng.org/i/wp-content/uploads/2023/06/Nigeria-Data-Protection-Act-2023.pdf
- NDPC (registration, CAR, FAQs) — https://ndpc.gov.ng/ and https://ndpc.gov.ng/faqs/
- NDPC GAID / DCPMI registration analysis (Aluko & Oyebode, 2025) — https://www.aluko-oyebode.com/wp-content/uploads/2025/04/Compliance-Analysis_Considerations-on-the-Updated-Registration-of-DCPMI-Aluko_Oyebode.pdf
- DCPMI guidance notice highlights (Mondaq) — https://www.mondaq.com/nigeria/data-protection/1434270/key-highlights-of-the-guidance-notice-on-registration-of-data-controllers-and-data-processors-of-major-importance
- NITDA National Cloud Technical Guideline 2026 — https://nitda.gov.ng/wp-content/uploads/2026/08/NCTG-Final-Signed.pdf
- NITDA National Cloud Computing Guideline 2026 — https://nitda.gov.ng/wp-content/uploads/2026/08/NCCG-Final-signed.pdf
- Nigeria data-centre & cloud regulatory landscape (Mondaq, 2026) — https://www.mondaq.com/nigeria/data-protection/1771888/path-to-a-digital-economy-navigating-nigerias-data-centre-and-cloud-ecosystem
- NCC licensing requirements — https://www.ncc.gov.ng/new-license-applications and https://ncc.gov.ng/frequently-asked-questions/what-are-requirements-obtaining-licence
- Nigeria Tax Administration Act 2025 — https://tat.gov.ng/NIGERIA-TAX-ADMINISTRATION-ACT-2025.pdf
- VAT changes under NTA 2025 (BDO) — https://www.bdo.global/en-gb/insights/tax/indirect-tax/nigeria-new-legislation-includes-important-changes-to-vat-rules
- E-invoicing / EFS phased rollout (KPMG, 2026) — https://kpmg.com/us/en/taxnewsflash/news/2026/02/nigeria-phased-rollout-e-invoicing-electronic-fiscal-system.html
- NITDA e-invoicing guideline 2025 — https://nitda.gov.ng/wp-content/uploads/2025/08/NATIONAL-REGULATORY-GUIDELINE-FOR-ELECTRONIC-INVOICING-IN-NIGERIA-2025.pdf
- CBN payments system — https://www.cbn.gov.ng/PaymentsSystem/
- GDPR Article 27 / EDPB territorial-scope guidelines — https://www.edpb.europa.eu/system/files/documents/files/file1/edpb_guidelines_3_2018_territorial_scope_after_public_consultation_en_1.pdf

---

## 11. Appendix — Launch now vs. later (deferral matrix)

You can launch a lean, invite-only beta before every item is in place. This matrix separates what blocks launch from what can be sequenced. It is a planning tool, not legal advice.

| Item | Launch now? | Deadline / trigger | Why |
|---|---|---|---|
| CAC incorporation (RC + registered address) | **Yes — before taking money** | Now (days) | No limited liability, no corporate bank/Paystack account, cannot sign Terms/DPA as a company |
| TIN | **Yes** | Now (days) | Mandatory for every taxable person; needed for invoicing and most applications |
| Publish legal pack (Terms, Privacy, DPA, AUP, Cookies, SLA, Refund) | **Yes** | At launch | Ongoing consumer-protection and NDPA obligation; no filing required |
| Copyright/takedown agent | **Yes** | Before hosting third-party content | Needed for safe-harbour behaviour |
| Basic sanctions/PEP + abuse screening | **Yes (minimum viable)** | At launch | Criminal/civil exposure and upstream-provider risk |
| PCI DSS SAQ A confirmation | **Yes (paperwork)** | Before live payments | Confirm in writing with Paystack; you store no card data |
| NDPC DCPMI registration + DPO + ROPA | Launch, then file | Within **6 months** of becoming a DCPMI | NDPA registration window; fines apply after |
| Annual Compliance Audit Return (CAR) | Defer | By **31 March** each year (UHL/EHL) | Follows registration; via licensed DPCO |
| VAT registration/charging | Defer | When turnover > **₦100m** | Small-business exemption below threshold |
| E-invoicing (FIRS/NRS) | Defer | **2027–2028** for small taxpayers | Phased rollout |
| NITDA cloud registration / NDIAF | Defer | Before **1 Jan 2027** | National Cloud Technical Guideline mandatory then |
| CBN licence (PSSP/MMO/PSB) | **Not needed** | Only if wallet becomes withdrawable/transferable/custodial | Closed-loop prepaid credit is not e-money |
| NCC licence | **Not needed** | Only if you sell connectivity/VPN/fibre/colocation | Pure cloud hosting is outside NCC licensing |
| ISO 27001 / SOC 2 | Optional | When chasing enterprise/gov deals | Voluntary certification |
| GDPR Art. 27 representative + SCCs | **Only if EU** | Before marketing to EU users — or drop GDPR claims | GDPR applies to EU-targeted services |

### Suggested sequencing

- **Week 0–2:** CAC incorporation + RC/address; TIN; corporate bank + Paystack business account; publish the legal pack; appoint copyright agent; stand up basic sanctions/abuse screening.
- **Day 30:** NDPC pre-assessment; draft ROPA; name a DPO; confirm VAT status and add VAT fields to invoices.
- **Day 90:** file NDPC DCPMI registration; obtain counsel memo on NDPC category, CBN wallet characterization, NITDA applicability and VAT.
- **Before 1 Jan 2027:** complete NITDA/NDIAF registration and Tier requirements.
- **On trigger:** CBN licence if the wallet becomes redeemable; NCC if you add connectivity; GDPR Art. 27 if you target the EU.

### Lean-launch posture (reduces exposure while items are pending)

Invite-only/beta, no public EU marketing, wallet strictly closed-loop, clear beta terms, no data-residency claims you cannot meet, and no "NDPA/GDPR certified" claims. This buys time without pretending the obligations do not exist.

---

## Disclaimer

This document is a research summary for planning, not legal advice. Nigerian law and regulator guidance (especially NDPC, NITDA and tax/e-invoicing) are evolving through 2026–2027. Engage Nigerian counsel and a licensed DPCO to confirm scope, fees and filings applicable to NairaCloud before launch.
