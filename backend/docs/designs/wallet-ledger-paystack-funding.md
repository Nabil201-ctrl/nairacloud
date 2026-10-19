# NairaCloud Internal Wallet Ledger + Paystack Funding (Hardening Design)

| Field                | Value                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Author**           | TBD                                                                                                          |
| **Date**             | 2026-09-16                                                                                                   |
| **Status**           | Draft (rev 5 — OQ3: defer admin wallet adjust post-MVP)                                                      |
| **Scope**            | Hardening / completion of existing wallet + Paystack funding (not greenfield)                                |
| **Primary packages** | `backend/packages/domain/src/billing`, `backend/packages/prisma`, `frontend/apps/web`, `frontend/apps/admin` |

---

## Overview

NairaCloud already implements the classic “small wallet” pattern: an application-owned ledger (`Wallet` / `WalletTransaction`) for prepaid Naira balances, with Paystack used only as a funding ingress (and separately as instance checkout / card renewal). Money truth for prepaid spend lives in the ledger; Paystack is never treated as success based on browser redirect—only signature-verified webhooks plus `transaction/verify`, keyed by unique `reference`.

This design **formalizes that architecture as the platform standard**, audits gaps against production-grade wallet systems and the Kariaki/Medium patterns, and specifies concrete keep / fix / add work with file paths, API contracts, security, observability, rollout, Key Decisions, and an incremental PR plan. It is grounded in code that already ships in this monorepo.

---

## Background & Motivation

### Current state (what already ships)

**Ledger (DB)**

- Prisma models in [`backend/packages/prisma/schema.prisma`](backend/packages/prisma/schema.prisma): `Wallet` (`userId` unique, `balance Int`), `WalletTransaction` (`amount`, `type` CREDIT/DEBIT, `status` PENDING/SUCCESS/FAILED, unique `reference`, optional `metadata`).
- Added in migration `20260915052000_sync`.

**Wallet service** — [`backend/packages/domain/src/billing/wallet.service.ts`](backend/packages/domain/src/billing/wallet.service.ts)

| Method                    | Behavior today                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `getWallet`               | Upsert wallet; return balance + last 50 txs                                                                                         |
| `fundWallet`              | Reject `< ₦100`; create PENDING CREDIT; Paystack `initialize` (`amountKobo = amountNgn * 100`); callback `/billing/wallet-callback` |
| `verifyFunding`           | Owner-scoped verify via Paystack; **any non-`success` → FAILED** (breaks async bank_transfer/USSD)                                  |
| `processWalletWebhook`    | Verify + credit (idempotent if already SUCCESS)                                                                                     |
| `failFunding`             | PENDING → FAILED                                                                                                                    |
| `credit` / `creditToUser` | **Increments balance before** flipping PENDING→SUCCESS (double-credit race)                                                         |
| `deduct`                  | Check balance then decrement + DEBIT SUCCESS tx (non-atomic vs concurrent spend)                                                    |

**Billing / Paystack path separation**

- Instance checkout creates `Payment` PENDING with refs like `nc_*` — [`billing.service.ts`](backend/packages/domain/src/billing/billing.service.ts) `checkout`.
- Wallet funding creates `WalletTransaction` PENDING with refs like `wallet_fund_*`.
- Shared webhook `POST /v1/billing/webhooks/paystack` → signature check → BullMQ `billing.webhooks` → Redis lock → branch: if `walletTransaction` by reference exists, wallet path; else `Payment` path (`processWebhook`).
- `onChargeSuccess` verifies Paystack `status` only — **no amount/currency check**.

**Spend from wallet**

- [`instances.service.ts`](backend/packages/domain/src/instances/instances.service.ts) `create`: creates `Instance` CREATING, then `wallet.deduct`; on success creates `Payment` SUCCESS with `reference: wallet_${instanceId}`, creates `Subscription`, enqueues provisioning (**not one DB transaction**); on insufficient balance returns `next.action = 'checkout'` but leaves CREATING instance. Uses `Date.now() + 30d` for `nextBillingDate` (not calendar `addMonth`).

**Renewals today** — [`subscriptions.service.ts`](backend/packages/domain/src/subscriptions/subscriptions.service.ts) `dailySweep`:

1. Load ACTIVE subs with `nextBillingDate <= now`.
2. If `priceNgn === 0`, skip.
3. If no default `PaymentMethod`, `enterGrace` (never tries wallet).
4. Else create `Payment` PENDING `nc_renew_*`, then `chargeAuthorization`.
5. On card success: Payment SUCCESS + advance `nextBillingDate` via `addMonth` — **no Invoice**.
6. On failure: Payment FAILED + grace.

**Other credit source**

- Referrals credit via `WalletService.creditToUser` (`REFERRAL_BONUS_NGN = 509`), released by `ReferralService.rewardOnFirstPurchase()` on the referred customer's **first paid instance purchase** (wallet debit in `InstancesService.create`, or a confirmed Paystack charge in `BillingService.onChargeSuccess`). Signup alone pays nothing; the `PENDING → PAID_OUT` flip is the single-payout gate — [`referrals.service.ts`](backend/packages/domain/src/referrals/referrals.service.ts).

**Frontend**

- Customer wallet UI: [`frontend/apps/web/app/dashboard/billing/wallet/page.tsx`](frontend/apps/web/app/dashboard/billing/wallet/page.tsx) (min **₦1,000** client-side).
- Dashboard overview shows balance from `GET /v1/billing/wallet`.
- **Missing:** `/billing/wallet-callback` and `/billing/callback` routes (backend still sets these callback URLs).
- Deploy wizard [`instances/new/page.tsx`](frontend/apps/web/app/dashboard/instances/new/page.tsx): fake progress UI, then `POST /v1/instances`, **ignores `next.action`**, always toasts “is live”.
- Admin “Payments (Wallet)” ([`payments/page.tsx`](frontend/apps/admin/app/payments/page.tsx)) expects `{ customerId, amount, channel, webhookAt, status: "Success"|"Pending"|… }` but `/v1/admin/payments` returns raw Prisma (`userId`, `amountNgn`, `createdAt`, enum status) — field-shape mismatch, not just a bad title.
- Customer detail “Wallet Status” is derived from subscriptions, not `Wallet.balance`; “Wallet Top-ups” lists `Payment` rows.

**Docs**

- [`ARCHITECTURE.md`](backend/docs/ARCHITECTURE.md): Paystack initialize → webhook → verify → provision; renewals via saved auth.
- [`SECURITY.md`](backend/docs/SECURITY.md): signature, idempotent reference, frontend success ignored.
- [`FRONTEND_INTEGRATION.md`](backend/docs/FRONTEND_INTEGRATION.md): documents checkout + poll; **does not document wallet fund/verify**.
- [`SOURCE_OF_TRUTH.md`](frontend/SOURCE_OF_TRUTH.md): “Paystack redirect is NEVER success.”

**Env / metrics today**

- [`env.ts`](backend/packages/common/src/config/env.ts): no feature-flag pattern.
- API registers `@willsoto/nestjs-prometheus` with default metrics only ([`apps/api/src/app.module.ts`](backend/apps/api/src/app.module.ts)); no custom `makeCounterProvider` usage yet.

### Pain points

1. **Concurrency bug on `deduct`:** balance read outside the write transaction → double-spend under concurrent create/renew.
2. **No Paystack amount reconciliation** on wallet credit or `Payment` success.
3. **Premature FAILED on verify** for async channels (`pending`/`ongoing` treated as failure).
4. **Double-credit race:** balance increment before PENDING→SUCCESS.
5. **Min amount mismatch:** backend ₦100 vs UI ₦1,000; DTO `@Min(1)` weaker still.
6. **Missing callback pages** → broken post-Paystack UX.
7. **Renewals ignore wallet** despite admin copy.
8. **Create path not transactional** with deduct → money loss or CREATING orphans.
9. **Admin ledger invisible** + Payment list field-shape drift.
10. **Orphan PENDING funding** — no expiry.
11. **Deploy UX** fakes success and ignores `next.action`.
12. **`nextBillingDate` policy drift** (30×86400 vs `addMonth`).

---

## Goals & Non-Goals

### Goals

1. Document **money truth**: ledger is source of truth for prepaid balance; Paystack is ingress (funding) and optional card path for checkout/renewal.
2. Harden credit/debit against races, double-credit, amount mismatch, and async verify statuses.
3. Complete funding UX: callback pages, verify polling, channel support, consistent mins.
4. Make **wallet-first renewals** match product positioning (prepaid cloud), with precise control flow.
5. Make instance create debit + recognition markers transactional; fix deploy UX.
6. Separate and clarify `Payment` vs ledger in admin APIs/UI (including DTOs).
7. Add observability via existing Prometheus module; ship via incremental PRs.

### Non-Goals

- P2P wallet transfers (Medium article feature).
- Multi-currency or storing balances in kobo as primary unit.
- Replacing Paystack or adding Flutterwave/etc.
- Full double-entry accounting / sub-ledger per invoice line.
- Changing agent/provisioning architecture.
- Instant bank-transfer settlement guarantees beyond Paystack webhooks.
- Syncing balances from Paystack Dedicated Virtual Accounts (out of scope).

---

## Money truth (platform standard)

```mermaid
flowchart TB
  subgraph ingress [Funding ingress - Paystack]
    PS[Paystack Checkout<br/>card / bank / USSD / bank_transfer]
  end

  subgraph ledger [Application ledger - money truth for prepaid]
    W[Wallet.balance<br/>integer NGN]
    WT[WalletTransaction<br/>CREDIT/DEBIT · PENDING/SUCCESS/FAILED]
  end

  subgraph spend [Spend / recognition]
    INST[Instance create debit]
    REN[Subscription renewal debit]
    REF[Referral credit]
    PAY_W[Payment SUCCESS<br/>reference wallet_instanceId<br/>marker only]
  end

  subgraph card_path [Card / direct Paystack path - parallel]
    PAY[Payment PENDING→SUCCESS<br/>nc_* / nc_renew_*]
    SUB[Subscription + Invoice]
  end

  PS -->|verify + webhook only| WT
  WT -->|CREDIT SUCCESS| W
  W -->|DEBIT SUCCESS| INST
  W -->|DEBIT SUCCESS| REN
  REF --> WT
  INST --> PAY_W
  PS -.->|instance checkout without wallet| PAY
  PAY --> SUB
```

**Rules (normative):**

1. **Unit of account:** whole Naira (`Int`). `Wallet.balance = 3500` means ₦3,500. `PriceTag` / `formatNaira` treat amounts as NGN, not kobo. Paystack API amounts are **kobo** (`amountNgn * 100`) only inside `PaystackClient`.
2. **Funding success:** only after (a) HMAC-verified webhook **or** authenticated `POST /wallet/verify`, **and** (b) verify returns terminal `success`, **and** (c) paid kobo equals expected `tx.amount * 100` (and `currency === 'NGN'` when present).
3. **Funding verify state machine** (shared by `verifyFunding` and `processWalletWebhook`):

| Paystack `data.status` (or event)            | Ledger action                                                                                  |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `success` + amount match                     | Conditional PENDING→SUCCESS + credit `tx.amount`                                               |
| `success` + amount **mismatch**              | PENDING→**FAILED**, metadata `reason: amount_mismatch`, **do not credit either amount**, alert |
| `failed`, `abandoned`, `reversed`            | PENDING→FAILED                                                                                 |
| `charge.failed` webhook                      | `failFunding` (PENDING→FAILED)                                                                 |
| `pending`, `ongoing`, unknown / network blip | **Leave PENDING**; API returns `{ status: 'PENDING' }`                                         |

Today’s “any non-success → FAILED” in `verifyFunding` is a bug relative to `bank_transfer` / USSD and **must be fixed**.

4. **Redirect is never success.** Callback pages only trigger verify + poll.
5. **Spend:** only via atomic `WalletService.deduct`.
6. **`Payment` rows with `wallet_*` / `wallet_renew_*` references** are recognition markers—not a second balance.
7. **Billing period helper:** all create / checkout-success / renewal paths use the same `addMonth(from: Date)` helper (calendar month). Do not use `30 * 86400_000`.

---

## Proposed Design

### Keep (already correct direction)

| Area                         | Keep                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Separate models              | `Wallet`/`WalletTransaction` vs `Payment`                                                                                |
| Reference prefixes           | `wallet_fund_*`, `wallet_debit_*`, `wallet_${instanceId}`, `nc_*`, `nc_renew_*`, `referral_credit_*`                     |
| Webhook pipeline             | Signature → enqueue → Redis `lock:webhook:{ref}` → branch wallet vs payment                                              |
| Instance create wallet-first | Try deduct before forcing checkout                                                                                       |
| Referral credits into wallet | `creditToUser`                                                                                                           |
| NGN whole-naira storage      | Do not migrate to kobo                                                                                                   |
| Conditional capacity pattern | Mirror [`SchedulerService.reserveCapacity`](backend/packages/domain/src/scheduler/scheduler.service.ts) for wallet debit |

### Fix (correctness / security)

| Gap                                       | Severity      | Fix                                                                                                                                                                                                                                                                                        | Files                                                           |
| ----------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `deduct` TOCTOU                           | **High**      | See **Atomic deduct** snippet below. `FOR UPDATE` **not** required when using conditional `UPDATE … WHERE balance >= amt`.                                                                                                                                                                 | `wallet.service.ts`                                             |
| Credit ignores Paystack paid amount       | **High**      | **Mandatory** on wallet **and** `Payment` (`onChargeSuccess` / `retryVerification`): `verified.amount === expectedKobo` and `currency === 'NGN'` when present.                                                                                                                             | `wallet.service.ts`, `billing.service.ts`, `paystack.client.ts` |
| Amount-mismatch disposition               | **High**      | Always mark terminal **FAILED** with metadata `{ reason: 'amount_mismatch', expectedKobo, paidKobo }`; emit metric/alert; **never** auto-credit paid or expected amount. Ops: Paystack refund or audited admin adjust. Retry-verify will not “fix” a true mismatch.                        | both services                                                   |
| Double-credit window                      | **High**      | **Normative order** in `creditFromPending(reference)`: (1) `UPDATE … SET status=SUCCESS WHERE reference=? AND status='PENDING'`; (2) if count≠1 return; (3) `balance += amount`. Merge-blocking race test in PR1. Referral path: insert SUCCESS with unique ref (unique violation = skip). | `wallet.service.ts`                                             |
| Premature FAILED on async verify          | **High**      | Apply state machine above; callback poll returns PENDING until timeout UX.                                                                                                                                                                                                                 | `wallet.service.ts`, callback page                              |
| Min amount drift                          | **Medium**    | **Resolved:** `MIN_WALLET_FUND_NGN = 1000` (KD5).                                                                                                                                                                                                                                          | `constants.ts`, controller, service, UI                         |
| Missing callbacks                         | **High (UX)** | Add callback pages; land early (after PR1/PR2) for E2E funding.                                                                                                                                                                                                                            | `frontend/apps/web`                                             |
| Renewals ignore wallet                    | **High**      | Wallet-first `dailySweep` — see **Renewal control flow** below.                                                                                                                                                                                                                            | `subscriptions.service.ts`, module                              |
| Create path money loss / orphans          | **High**      | Wallet path: one TX deduct + Payment + Sub + Invoice; insufficient → rollback + `fund_required`. Checkout path: intentional unpaid CREATING + `instanceId` (KD15 Option B).                                                                                                                | `instances.service.ts`                                          |
| Admin conflation + DTO drift              | **Medium**    | Separate ledger APIs; map Payment list DTO; real balance on customer detail.                                                                                                                                                                                                               | admin controller + UI                                           |
| No invoice on wallet create / any renewal | **Medium**    | Invoice PAID on wallet-paid create (**PR6**) **and** on both wallet and card renewal success (**PR5**).                                                                                                                                                                                    | instances + subscriptions                                       |
| Renewal debit vs markers not atomic       | **Critical**  | Idempotent wallet renewal: skip if SUCCESS `wallet_renew_{subId}_{period}` exists; else `deductInTx` + Payment + Invoice + `addMonth` in **one** transaction with deterministic debit ref `wallet_debit_renew_{subId}_{period}`.                                                           | `subscriptions.service.ts`, `wallet.service.ts`                 |
| `nextBillingDate` drift                   | **Medium**    | Standardize on `addMonth` everywhere.                                                                                                                                                                                                                                                      | instances, billing, subscriptions                               |
| `FundWalletDto` `@Min(1)`                 | **Low**       | `@Min(MIN_WALLET_FUND_NGN)`                                                                                                                                                                                                                                                                | `billing.controller.ts`                                         |

### Atomic deduct (normative implementation)

`Prisma.decrement` cannot express `balance >= amt`. Use `$executeRaw` inside `prisma.$transaction`, mirroring `reserveCapacity`:

```ts
async deduct(userId: string, amountNgn: number, description: string): Promise<boolean> {
  if (amountNgn <= 0) return false;
  const reference = `wallet_debit_${randomToken(8)}`;

  return this.prisma.$transaction(async (tx) => {
    // Ensure wallet row exists (no-op if present)
    await tx.wallet.upsert({
      where: { userId },
      update: {},
      create: { userId, balance: 0 },
    });

    const updated = await tx.$executeRaw`
      UPDATE "Wallet"
      SET balance = balance - ${amountNgn},
          "updatedAt" = NOW()
      WHERE "userId" = ${userId}
        AND balance >= ${amountNgn}
    `;
    if (updated !== 1) return false;

    await tx.walletTransaction.create({
      data: {
        wallet: { connect: { userId } },
        amount: amountNgn,
        type: 'DEBIT',
        status: 'SUCCESS',
        reference,
        description,
      },
    });
    return true;
  });
}
```

`SELECT … FOR UPDATE` is **unnecessary** when this conditional update is used.

### Normative pending-funding credit algorithm

```ts
// After Paystack verify === success AND amount match:
await prisma.$transaction(async (tx) => {
  const flipped = await tx.walletTransaction.updateMany({
    where: { reference, status: 'PENDING' },
    data: { status: 'SUCCESS' },
  });
  if (flipped.count !== 1) return; // already SUCCESS or FAILED

  const row = await tx.walletTransaction.findUniqueOrThrow({
    where: { reference },
    include: { wallet: true },
  });
  await tx.wallet.update({
    where: { userId: row.wallet.userId },
    data: { balance: { increment: row.amount } },
  });
  // Persist metadata (channel, paid kobo, …) on the same row in this transaction.
});
```

Order **flip then increment** is mandatory (merge-blocking race test in PR1).

### Add

| Addition                         | Why                                                                          | Where                                     |
| -------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------- |
| Explicit Paystack `channels`     | Naira-first rails                                                            | `paystack.client.ts`                      |
| Pending funding expiry           | **24h** after `createdAt` → FAILED (`reason: expired`)                       | cron job + `JOBS`                         |
| Verify metadata                  | channel, paid kobo, fees                                                     | `WalletTransaction.metadata`              |
| Admin wallet APIs + Payment DTOs | Real ledger + truthful Payment list                                          | `admin.controller.ts`                     |
| Custom Prometheus counters       | Via `@willsoto/nestjs-prometheus` `makeCounterProvider`                      | domain + `apps/api`                       |
| `WalletModule` extraction        | Break Billing↔Subscriptions cycle; share `deductInTx`                        | new `wallet.module.ts`                    |
| Deploy UX rewrite                | Stop fake “live”; honor `provisioning` / `fund_required` / `checkout` (KD15) | `instances/new/page.tsx` (PR3b after PR6) |
| Docs                             | Wallet money-truth                                                           | `backend/docs/*`                          |
| Tests                            | Race credit, race deduct, amount mismatch, async PENDING                     | `*.spec.ts`                               |

---

### Sequence: Fund → Paystack → Webhook → Credit

```mermaid
sequenceDiagram
  actor U as User
  participant Web as Web SPA
  participant API as Nest API
  participant W as WalletService
  participant DB as Postgres
  participant PS as Paystack
  participant Q as BullMQ billing.webhooks
  participant Worker as Worker

  U->>Web: Enter amount (≥ ₦1,000)
  Web->>API: POST /v1/billing/wallet/fund { amount }
  API->>W: fundWallet(userId, amountNgn)
  W->>DB: upsert Wallet; insert WalletTransaction PENDING CREDIT
  W->>PS: POST /transaction/initialize<br/>amount=kobo, channels=[card,bank,ussd,bank_transfer],<br/>callback=/billing/wallet-callback
  PS-->>W: authorization_url, reference
  W-->>Web: { checkoutUrl, reference }
  Web->>PS: Redirect checkout
  U->>PS: Pay (card / transfer / USSD)
  PS-->>Web: Redirect wallet-callback?reference=…
  Note over Web: Redirect ≠ success
  Web->>API: POST /v1/billing/wallet/verify { reference }
  API->>W: verifyFunding
  W->>PS: GET /transaction/verify/:reference
  PS-->>W: status, amount (kobo), currency, channel
  alt status=success AND amount match
    W->>DB: UPDATE tx PENDING→SUCCESS (count=1) then balance += amountNgn
    W-->>Web: { status: SUCCESS, balance }
  else status in pending/ongoing/unknown
    W-->>Web: { status: PENDING }
    Note over Web: Poll verify / GET wallet; show “confirming payment”
  else terminal failed OR amount_mismatch
    W->>DB: mark FAILED + metadata
    W-->>Web: { status: FAILED } / error
  end

  PS->>API: POST /v1/billing/webhooks/paystack (HMAC)
  API->>Q: enqueue PROCESS_WEBHOOK (jobId=reference)
  Q->>Worker: processWebhook
  Worker->>W: processWalletWebhook → same state machine
```

**Callback poll UX (resolves Open Q4):** poll verify every 2–3s for up to ~2 minutes; if still PENDING, show “Payment is still confirming (common for bank transfer). We’ll credit your wallet when Paystack confirms—usually within a few minutes.” User can leave; webhook completes credit. Do not toast failure on PENDING.

### Sequence: Spend / Deduct (instance create) — dual money paths (KD15)

NairaCloud keeps **both** create paths that already exist in product positioning:

1. **Wallet** (default) — prepaid ledger debit.
2. **Card / Paystack checkout** — intentional unpaid `CREATING` + `POST /v1/billing/checkout { instanceId }` (unchanged endpoint).

```mermaid
sequenceDiagram
  actor U as User
  participant Web as Web SPA
  participant API as InstancesService
  participant Bill as BillingService
  participant DB as Postgres
  participant Prov as Provisioning queue
  participant PS as Paystack

  U->>Web: Deploy — choose Pay from wallet OR Pay with Paystack
  alt payWith=wallet (default)
    Web->>API: POST /v1/instances { …, payWith: 'wallet' }
    API->>DB: BEGIN; INSERT CREATING; deductInTx
    alt debit ok
      API->>DB: Payment SUCCESS wallet_{id}; Sub; Invoice; COMMIT
      API->>Prov: PROVISION_INSTANCE
      API-->>Web: next.action=provisioning, instanceId
    else insufficient
      API->>DB: ROLLBACK CREATING
      API-->>Web: next.action=fund_required<br/>recreate payload, no instanceId
      Web->>Web: Deep-link wallet fund; re-POST with payWith=wallet<br/>OR switch UI to payWith=checkout
    end
  else payWith=checkout
    Web->>API: POST /v1/instances { …, payWith: 'checkout' }
    API->>DB: INSERT Instance CREATING (no debit)
    API-->>Web: next.action=checkout, instanceId
    Web->>Bill: POST /v1/billing/checkout { instanceId }
    Bill->>PS: initialize (nc_* Payment PENDING)
    Bill-->>Web: authorization_url
    Web->>PS: Paystack checkout
    Note over Web: /billing/callback — poll instance; redirect ≠ success
  end
```

**Normative create-path rules (KD15 — locked, Option B):**

| Client intent         | Body                        | Server behavior                                                                               | `next.action`                                              |
| --------------------- | --------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Prepaid (default)     | `payWith: 'wallet'` or omit | One TX: CREATING + `deductInTx` + Payment `wallet_{id}` + Sub + Invoice; enqueue after commit | `provisioning` + `instanceId`                              |
| Prepaid, insufficient | same                        | **Roll back** CREATING; **no** `instanceId`                                                   | `fund_required` + recreate payload                         |
| Card / Paystack       | `payWith: 'checkout'`       | Persist unpaid CREATING **intentionally**; no wallet debit                                    | `checkout` + `instanceId` (client calls existing checkout) |

Additional rules:

1. Compensating `credit` is **admin-only emergency**.
2. `nextBillingDate = addMonth(new Date())` on wallet-paid success (and on Paystack `onChargeSuccess` as today).
3. **Do not** claim “re-POST create then checkout” without `payWith: 'checkout'` — that loop cannot obtain an `instanceId` under the wallet branch.
4. Unpaid-CREATING sweeper (OQ6) applies to **`payWith: 'checkout'`** instances that never reach Payment SUCCESS (e.g. abandon after 24h)—not to `fund_required`.

**API shapes:**

```ts
// Request (additive field on create DTO)
{
  planId, hostname?, image, sshKeyId,
  payWith?: 'wallet' | 'checkout'  // default 'wallet'
}

// Wallet success
{ instance, next: { action: 'provisioning', message: '…' } }

// Wallet insufficient — instance NOT persisted
{
  next: {
    action: 'fund_required',
    planId, image?, sshKeyId?, hostname?,
    message: 'Insufficient wallet balance — fund wallet then retry deploy, or choose Pay with Paystack'
  }
}

// Explicit card path — instance persisted CREATING, unpaid
{
  instance,  // has id
  next: {
    action: 'checkout',
    instanceId: string,
    message: 'Initialize payment via POST /v1/billing/checkout'
  }
}
```

**Why not Option A (wallet-only create):** would remove card-funded first deploy—a product regression for Paystack-native NairaCloud.

**Why not Option C (create+initialize atomic) for now:** existing `POST /v1/billing/checkout` already works; Option B preserves it with an explicit create flag. Option C remains a possible later UX optimization (return `checkoutUrl` from create) without changing money-truth.

### Sequence: Renewal — wallet-first control flow

```mermaid
sequenceDiagram
  participant Cron as dailySweep
  participant W as WalletService
  participant PS as Paystack
  participant DB as Postgres

  Cron->>DB: ACTIVE subs nextBillingDate <= now
  loop each due sub
    alt plan.priceNgn === 0
      Cron-->>Cron: continue
    else already renewed this period?
      Cron->>DB: find Payment SUCCESS wallet_renew_{subId}_{period}
      alt exists
        Cron-->>Cron: skip (idempotent)
      else wallet path in one TX
        Cron->>DB: BEGIN
        Cron->>W: deductInTx(tx, …, ref=wallet_debit_renew_{subId}_{period})
        alt debit ok
          Cron->>DB: Payment SUCCESS wallet_renew_{subId}_{period}
          Cron->>DB: Invoice PAID; addMonth; COMMIT
        else insufficient
          Cron->>DB: ROLLBACK
          Cron->>DB: find default PaymentMethod
          alt no card
            Cron->>DB: enterGrace (no Payment)
          else has card
            Cron->>DB: Payment PENDING nc_renew_*
            Cron->>PS: chargeAuthorization
            alt card ok
              Cron->>DB: SUCCESS + Invoice + addMonth
            else
              Cron->>DB: FAILED + enterGrace
            end
          end
        end
      end
    end
  end
```

**Precise `dailySweep` wallet path (normative — idempotent):**

```ts
for (const sub of due) {
  if (sub.plan.priceNgn === 0) continue;

  const period = formatYm(sub.nextBillingDate); // e.g. 2026-09
  const paymentRef = `wallet_renew_${sub.id}_${period}`;
  const debitRef = `wallet_debit_renew_${sub.id}_${period}`;

  // Idempotency gate: already recognized this period → skip (no second debit).
  const already = await this.prisma.payment.findUnique({ where: { reference: paymentRef } });
  if (already?.status === PaymentStatus.SUCCESS) {
    continue;
  }

  if (this.config.get('WALLET_FIRST_RENEWAL')) {
    try {
      await this.prisma.$transaction(async (tx) => {
        // Deterministic debit ref: unique violation ⇒ already debited this period.
        const debited = await this.wallet.deductInTx(tx, {
          userId: sub.userId,
          amountNgn: sub.plan.priceNgn,
          reference: debitRef,
          description: `Renewal ${sub.instance.hostname} (${sub.plan.name})`,
        });
        // deductInTx: conditional balance update + insert DEBIT SUCCESS with given reference.
        // If reference already exists as SUCCESS, return true without decrementing again.
        if (!debited) {
          throw new InsufficientWalletError(); // abort TX → card fallback below
        }
        await tx.payment.create({
          data: {
            userId: sub.userId,
            subscriptionId: sub.id,
            instanceId: sub.instanceId,
            reference: paymentRef,
            amountNgn: sub.plan.priceNgn,
            status: PaymentStatus.SUCCESS,
          },
        });
        await tx.invoice.create({ /* PAID */ });
        await tx.subscription.update({
          where: { id: sub.id },
          data: {
            status: SubStatus.ACTIVE,
            nextBillingDate: addMonth(sub.nextBillingDate),
            graceEndsAt: null,
          },
        });
      });
      charged++;
      continue;
    } catch (e) {
      if (!(e instanceof InsufficientWalletError) && !isUniqueConflictOn(paymentRef, debitRef, e)) {
        throw e;
      }
      // Unique conflict on paymentRef/debitRef after partial prior success:
      // re-check Payment SUCCESS and treat as done; never debit again.
      const again = await this.prisma.payment.findUnique({ where: { reference: paymentRef } });
      if (again?.status === PaymentStatus.SUCCESS) {
        charged++;
        continue;
      }
      // else fall through to card
    }
  }

  // Card fallback — only now look up PaymentMethod (unchanged structure)
  const pm = await this.prisma.paymentMethod.findFirst({
    where: { userId: sub.userId, isDefault: true },
  });
  if (!pm) {
    await this.enterGrace(sub);
    graced++;
    continue; // no Payment row
  }

  const reference = `nc_renew_${randomToken(10)}`;
  await this.prisma.payment.create({
    data: {
      userId: sub.userId,
      subscriptionId: sub.id,
      instanceId: sub.instanceId,
      reference,
      amountNgn: sub.plan.priceNgn,
      status: PaymentStatus.PENDING,
    },
  });
  try {
    const result = await this.paystack.chargeAuthorization({ … });
    if (result.status && result.data?.status === 'success') {
      await this.prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { reference },
          data: { status: SUCCESS, rawPayload: … },
        });
        await tx.invoice.create({ /* PAID */ });
        await tx.subscription.update({
          where: { id: sub.id },
          data: { nextBillingDate: addMonth(sub.nextBillingDate), status: ACTIVE, graceEndsAt: null },
        });
      });
      charged++;
    } else {
      await this.prisma.payment.update({ where: { reference }, data: { status: FAILED } });
      await this.enterGrace(sub);
      graced++;
    }
  } catch {
    await this.enterGrace(sub);
    graced++;
  }
}
// existing GRACE→SUSPENDED and delete-after logic unchanged
```

**`deductInTx` contract (add in PR1, used by create + renewals):**

```ts
deductInTx(tx, { userId, amountNgn, reference, description }): Promise<boolean>
// 1) If WalletTransaction SUCCESS with `reference` exists → return true (no second decrement)
// 2) Else conditional UPDATE balance WHERE >= amount; if 0 rows → return false
// 3) INSERT DEBIT SUCCESS with that `reference`
```

Public `deduct()` keeps generating `wallet_debit_*` random refs for one-shot spends; renewals **must** pass deterministic `wallet_debit_renew_{subId}_{period}`.

**Merge-blocking test (PR5):** simulate crash after debit commit is impossible if debit+Payment share one TX; additionally, duplicate sweep with pre-existing SUCCESS `wallet_renew_*` → zero new debits; duplicate sweep with existing SUCCESS debit ref but missing Payment (manual fault injection via partial insert) → unique path recovers without second decrement.

**Module wiring (normative — avoids Nest cycle):**

Today `BillingModule` already `imports: [SubscriptionsModule]` and exports `WalletService`; `SubscriptionsModule` provides its own `PaystackClient` and does **not** import `BillingModule` (avoids `BillingModule → SubscriptionsModule → BillingModule`).

**Do not** have `SubscriptionsModule` import `BillingModule`. Instead extract:

```ts
// wallet.module.ts (new)
@Module({
  providers: [WalletService, PaystackClient],
  exports: [WalletService, PaystackClient],
})
export class WalletModule {}

// BillingModule imports WalletModule + SubscriptionsModule; drop local WalletService/PaystackClient providers
// SubscriptionsModule imports WalletModule (+ NotificationsModule); drop duplicate PaystackClient provider
// InstancesModule / ReferralsModule already import BillingModule (WalletService re-exported) OR import WalletModule directly
```

Ship `WalletModule` extraction in **PR1** (or PR5 at latest, but PR1 preferred so create/renewals share `deductInTx`). `forwardRef` both ways is acceptable only as a temporary escape hatch—not the preferred design.

**Invoices:** card renewals **also** gain Invoice PAID in **PR5** (parity is both paths).

**Scale note:** sequential per-sub loop is fine while due-sub count is small (current 2-node MVP). If growth warrants, enqueue one BullMQ job per due subscription later; not required now.

**Flag:** `WALLET_FIRST_RENEWAL` (boolean env, default `false` in prod until soak; `true` in staging). When false, skip wallet block and keep today’s card-only behavior. Add to `envSchema` in **PR5**.

---

## API / Interface Changes

### Existing (keep contracts; tighten validation)

| Method | Path                            | Notes                                                                                                                                                                                                                                                                                             |
| ------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/v1/billing/wallet`            | `{ balance, transactions[] }` — balance in NGN                                                                                                                                                                                                                                                    |
| POST   | `/v1/billing/wallet/fund`       | Body `{ amount }` NGN; min **1000**; `{ checkoutUrl, reference }`                                                                                                                                                                                                                                 |
| POST   | `/v1/billing/wallet/verify`     | `{ reference }` → `{ status: 'SUCCESS'\|'PENDING'\|'FAILED', balance? }` — **PENDING is success HTTP 200**, not error                                                                                                                                                                             |
| POST   | `/v1/billing/webhooks/paystack` | Unchanged                                                                                                                                                                                                                                                                                         |
| POST   | `/v1/billing/checkout`          | Unchanged + channels                                                                                                                                                                                                                                                                              |
| POST   | `/v1/instances`                 | Body may include `payWith?: 'wallet'\|'checkout'` (default `wallet`). Wallet success → `provisioning`; wallet insufficient → `fund_required` (no `instanceId`); `payWith:'checkout'` → persist CREATING + `next.action='checkout'` + `instanceId` for existing `POST /v1/billing/checkout` (KD15) |

**DTO:**

```ts
class FundWalletDto {
  @IsInt()
  @Min(1000) // MIN_WALLET_FUND_NGN
  amount!: number;
}
```

**PaystackClient** — extend initialize + verify typing:

```ts
channels?: Array<'card' | 'bank' | 'ussd' | 'bank_transfer' | 'qr' | 'mobile_money'>;

// verify() return type must include:
{
  status: string;
  amount: number;      // kobo
  currency?: string;   // 'NGN'
  channel?: string;
  paid_at?: string;
  fees?: number;
  reference: string;
  authorization?: { … };
  metadata?: Record<string, unknown>;
}
```

Default channels (wallet fund + checkout): `['card', 'bank', 'ussd', 'bank_transfer']`.

### Admin APIs

| Method | Path                                                    | Purpose                                                             |
| ------ | ------------------------------------------------------- | ------------------------------------------------------------------- |
| GET    | `/v1/admin/customers/:id/wallet`                        | `{ balance, transactions }` from ledger                             |
| GET    | `/v1/admin/wallet-transactions`                         | Paginated ledger (status, type, q)                                  |
| POST   | `/v1/admin/wallet-transactions/:reference/retry-verify` | Re-verify funding; no-op / re-alert on amount_mismatch (MVP)        |
| POST   | `/v1/admin/customers/:id/wallet/adjust`                 | **Deferred — PR7b only** (audited CREDIT/DEBIT). Not in launch PR7. |

**Admin Payment list DTO** (fix `/v1/admin/payments` response mapping — do not change Prisma names in DB):

```ts
{
  id: string;
  reference: string;
  customerId: string; // from userId
  amount: number; // from amountNgn (NGN)
  status: 'Success' | 'Failed' | 'Pending'; // map enum
  channel: string; // from rawPayload/metadata or '—'
  webhookAt: string; // updatedAt or createdAt ISO
  createdAt: string;
}
```

Keep endpoint Payment-centric. Retitle UI to **“Paystack & recognition payments”** (or “Payments”), not “Wallet”.

### Frontend routes

| Route                      | Behavior                                                            |
| -------------------------- | ------------------------------------------------------------------- |
| `/billing/wallet-callback` | `reference` → verify; poll while PENDING; never trust query success |
| `/billing/callback`        | Instance checkout return; poll instance until not CREATING          |

---

## Data Model Changes

### Keep

Whole-NGN `Wallet.balance` / `WalletTransaction.amount`. No kobo migration.

### Additive

| Change                        | Rationale                              |
| ----------------------------- | -------------------------------------- |
| `WalletTransaction.updatedAt` | PENDING→SUCCESS timing                 |
| Index `(status, createdAt)`   | Expiry job (**24h** horizon — decided) |
| Optional `channel String?`    | Admin filters (else metadata)          |

**Mismatch metadata example:**

```json
{
  "reason": "amount_mismatch",
  "expectedKobo": 500000,
  "paidKobo": 10000,
  "currency": "NGN",
  "paystackStatus": "success"
}
```

---

## Alternatives Considered

### A. Store ledger in kobo everywhere

- **Pros:** Matches Paystack subunits.
- **Cons:** Touches every price/UI/seed; high risk.
- **Decision:** Reject. Keep NGN ints; assert kobo at verify boundary.

### B. Single `Payment` table for wallet funding

- **Pros:** One ops table.
- **Cons:** Mixes gateway state with internal ledger (referrals, spends).
- **Decision:** Reject. Keep dual paths + clear prefixes.

### C. Wallet-only renewals (no card fallback)

- **Pros:** Pure prepaid.
- **Cons:** Checkout-only card users suspend with empty wallet.
- **Decision:** Reject. Wallet-first, then card.

### D. Redis locks for deduct instead of conditional SQL

- **Pros:** Familiar.
- **Cons:** Extra dependency; SQL conditional update matches `reserveCapacity`.
- **Decision:** Reject Redis for deduct.

### E. Credit `verified.amount / 100` on mismatch (or always trust paid kobo)

- **Pros:** Customer “gets what they paid.”
- **Cons:** Diverges from initialized PENDING amount; invites partial-pay / tampering ambiguity; breaks idempotent expected-amount accounting.
- **Decision:** Reject. On mismatch: FAILED + alert + refund/adjust runbook; never auto-credit either side.

### F. Paystack Dedicated Virtual Account balance sync

- **Pros:** Persistent account numbers for transfers.
- **Cons:** Different product; reconciliation complexity; not required for initialize+channels funding.
- **Decision:** Non-goal / reject for this design.

---

## Security & Privacy Considerations

| Threat                       | Mitigation                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| Spoofed funding via redirect | Ignore query success; verify API + webhook HMAC                                            |
| Webhook forgery              | HMAC SHA512 raw body; timing-safe compare                                                  |
| Double credit                | Flip PENDING→SUCCESS **before** increment; unique reference; Redis webhook lock            |
| Amount tampering             | Require paid kobo == expected; FAILED+alert on mismatch; **both** wallet and Payment paths |
| Overdraft                    | Conditional `balance >= amt` update                                                        |
| Async false failure          | Do not FAILED on `pending`/`ongoing`                                                       |
| CSRF on fund                 | Existing CSRF; verify may `@SkipCsrf` but still authenticated                              |
| Admin adjust abuse           | ADMIN + AuditLog                                                                           |
| PII in metadata              | Channel/amount only                                                                        |

---

## Observability

Register custom metrics with `@willsoto/nestjs-prometheus` (`makeCounterProvider` / `makeGaugeProvider`) in the billing domain module (API already has `PrometheusModule.register` in [`apps/api/src/app.module.ts`](backend/apps/api/src/app.module.ts); default metrics only today—add providers alongside Wallet/Billing services).

| Metric                                     | Type    | Labels                 |
| ------------------------------------------ | ------- | ---------------------- |
| `nairacloud_wallet_fund_initialized_total` | counter | —                      |
| `nairacloud_wallet_credit_total`           | counter | `source`               |
| `nairacloud_wallet_debit_total`            | counter | `reason`               |
| `nairacloud_wallet_debit_rejected_total`   | counter | —                      |
| `nairacloud_wallet_amount_mismatch_total`  | counter | `path=wallet\|payment` |
| `nairacloud_wallet_verify_pending_total`   | counter | —                      |
| `nairacloud_wallet_pending_funding`        | gauge   | —                      |

**Alerts:** amount mismatch > 0 / 5m; pending funding age; signature failure spikes.

**Logs:** `wallet.credit.amount_mismatch`, `wallet.verify.pending`, `wallet.debit.success`, etc.

---

## Rollout Plan

1. **No `WALLET_HARDENING_V1` flag.** Correctness fixes (atomic deduct, credit ordering, amount match, async verify states) ship **on**. Rollback = git revert of the hardening PR(s). Keeping a double-spend bug behind a flag is unsafe.
2. **Optional narrow kill-switch** `WALLET_REQUIRE_AMOUNT_MATCH` (env bool, default `true`): only if ops need to temporarily log-only mismatches during an incident. Prefer default-on; document in `envSchema`. Not a dual debit implementation.
3. **`WALLET_FIRST_RENEWAL`** (env bool, default `false` prod / `true` staging): product toggle for renewal behavior; add to `envSchema` in **PR5**.
4. Staging: Paystack test — card + bank_transfer; concurrent credit/debit tests; E2E fund after callback PR.
5. Prod: hardening → callbacks → renewals flag on → admin/docs.

---

## Gap audit summary

| Pattern / requirement            | Status                                      |
| -------------------------------- | ------------------------------------------- |
| App-owned ledger                 | **Present**                                 |
| Paystack funding ingress         | **Present**                                 |
| Redirect ≠ success               | **Documented; callback pages missing**      |
| Webhook + verify                 | **Present**                                 |
| Async verify state machine       | **Missing (bug today)**                     |
| Idempotent reference             | **Present**                                 |
| Atomic debit                     | **Missing**                                 |
| Credit flip-before-increment     | **Missing**                                 |
| Amount match (wallet + Payment)  | **Missing**                                 |
| Channels explicit                | **Missing**                                 |
| Pending expiry (24h)             | **Missing**                                 |
| Pay instance from wallet         | **Present** (needs transactional integrity) |
| Wallet-first renewals            | **Missing**                                 |
| Admin real ledger + Payment DTOs | **Missing**                                 |
| Frontend min = backend min       | **Mismatch → resolve to ₦1,000**            |
| `addMonth` everywhere            | **Missing on wallet create**                |
| Medium P2P / Dedicated VA sync   | **Out of scope**                            |

---

## Open Questions

1. ~~Minimum fund ₦1,000 vs ₦100?~~ **Resolved → ₦1,000 (KD5).**
2. ~~Wallet-first only when `balance > 0`?~~ **Resolved → always attempt atomic `deduct` first; insufficient is a no-op (KD7).**
3. ~~Manual admin adjust for launch?~~ **Resolved (KD17):** Defer adjust. MVP ships retry-verify + mismatch FAILED/alert runbook (Paystack refund / support). Audited admin adjust is **PR7b**, post-MVP, not launch-blocking.
4. ~~Bank transfer poll timeout UX?~~ **Resolved:** poll ~2 min then “still confirming” message; webhook completes credit (see callback section).
5. ~~Invoice on renewals?~~ **Resolved:** yes for wallet **and** card success in **PR5**.
6. ~~Insufficient-wallet vs card create / CREATING sweeper?~~ **Resolved (KD15 Option B):** `payWith: 'wallet'\|'checkout'`. Insufficient wallet → `fund_required` (rollback, no `instanceId`). Explicit checkout → intentional unpaid CREATING + `instanceId`. Sweeper (e.g. 24h) only for abandoned `payWith:'checkout'` CREATING without Payment SUCCESS.

---

## References

- Paystack payment channels: https://www.paystack.com/docs/payments/payment-channels/
- Medium wallet + Paystack: https://medium.com/@samadlawal110/how-i-built-a-wallet-funding-system-with-paystack-node-js-and-sqlite-bac46a28f2f1
- Kariaki Stephen LinkedIn pattern: application ledger + gateway funding ingress
- In-repo: `ARCHITECTURE.md`, `SECURITY.md`, `FRONTEND_INTEGRATION.md`, `SOURCE_OF_TRUTH.md`
- Code: `wallet.service.ts`, `billing.service.ts`, `billing.controller.ts`, `paystack.client.ts`, `instances.service.ts`, `subscriptions.service.ts`, `scheduler.service.ts` (`reserveCapacity`), `schema.prisma`, `apps/api/src/app.module.ts` (Prometheus)

---

## Key Decisions

1. **Ledger is prepaid money truth; Paystack is ingress (+ parallel card checkout/renewal).** Rationale: matches shipped models and Kariaki/Medium pattern.

2. **Balances stay whole NGN integers; kobo only at Paystack boundary.** Rationale: consistent with `priceNgn` / `PriceTag`; lower migration risk.

3. **Credit requires verify `success` AND amount kobo match on wallet and Payment paths.** Rationale: closes over-credit; consistency across money paths. Mismatch → FAILED + alert, never auto-credit.

4. **Debits use conditional SQL (`balance >= amount`) via `$executeRaw`, same pattern as [`SchedulerService.reserveCapacity`](backend/packages/domain/src/scheduler/scheduler.service.ts).** Rationale: fixes TOCTOU; `FOR UPDATE` unnecessary with conditional update.

5. **Minimum funding is ₦1,000** (`MIN_WALLET_FUND_NGN`). Rationale: align API with customer UI; remove drift. (Resolves former OQ1.)

6. **Explicit NGN channels: `card`, `bank`, `ussd`, `bank_transfer`.** Rationale: Naira-first product.

7. **Renewals always attempt wallet debit first (when `WALLET_FIRST_RENEWAL`), then saved-card fallback; no `balance > 0` pre-check.** Debit + Payment + Invoice + `addMonth` share one transaction via `deductInTx` with deterministic period refs; skip if `wallet_renew_{subId}_{period}` already SUCCESS. Rationale: prepaid positioning without double-debit on crash/retry. (Resolves former OQ2.)

8. **Do not merge `Payment` and `WalletTransaction`; fix admin DTOs/labels.** Rationale: different lifecycles; UI field-shape drift is part of the bug.

9. **No P2P transfers; no Dedicated VA sync.** Rationale: out of scope.

10. **Callback pages required; redirect never means paid; PENDING verify is first-class.** Rationale: async channels; backend URLs already point at missing routes.

11. **Hardening ships without a “keep old buggy debit” feature flag; renewals use `WALLET_FIRST_RENEWAL`.** Rationale: flags must not preserve double-spend.

12. **Pending funding expiry horizon is 24 hours.** Rationale: long enough for bank_transfer; short enough for ops hygiene.

13. **Normalize `nextBillingDate` with `addMonth` on create, checkout success, and renewal.** Rationale: avoid 30-day vs calendar-month drift.

14. **Pending-credit algorithm flips status before increment; race test is merge-blocking.** Rationale: current order can double-credit.

15. **Create keeps two money paths (Option B).** Default/`payWith:'wallet'`: transactional debit; on insufficient roll back and return `fund_required` (no `instanceId`). `payWith:'checkout'`: intentionally persist unpaid CREATING and return `checkout` + `instanceId` for existing `POST /v1/billing/checkout`. Rationale: preserves Paystack-native card-funded first deploy; avoids misleading `fund_or_checkout` that cannot call checkout without an instance. Rejects wallet-only create (Option A) as product regression. (Resolves OQ6.)

16. **Extract `WalletModule` (WalletService + PaystackClient) imported by Billing and Subscriptions; do not have SubscriptionsModule import BillingModule.** Rationale: today Billing already imports Subscriptions; one-way Billing←Subscriptions would cycle. Matches how Subscriptions already sidesteps the cycle with a local PaystackClient.

17. **Admin wallet adjust is deferred post-MVP.** Launch admin scope is ledger read APIs, Payment list DTOs/labels, and funding **retry-verify**; mismatch handling is FAILED + alert + refund runbook. Audited `POST …/wallet/adjust` ships later as **PR7b** (not launch-blocking). Rationale: product decision (OQ3); avoids privileged money mutation before ops runbooks mature. (Resolves OQ3.)

---

## PR Plan

### PR 1 — Wallet + Payment hardening + WalletModule **[merge-blocking correctness]**

- **Title:** `fix(billing): atomic debit, deductInTx, WalletModule, flip-before-credit, amount match, async verify`
- **Files:** new `wallet.module.ts`; `billing.module.ts` / `subscriptions.module.ts` / `instances.module.ts` / `referrals.module.ts` import adjustments; `wallet.service.ts` (`deduct`, `deductInTx`); `wallet.service.spec.ts` (race credit/deduct, mismatch, pending, deterministic-ref idempotency); `billing.service.ts` (**mandatory** Payment amount check); `paystack.client.ts` (verify typing); `constants.ts` (`MIN_WALLET_FUND_NGN`)
- **Dependencies:** None
- **Description:** Atomic deduct; `deductInTx` with optional deterministic reference; extract `WalletModule` so Subscriptions never imports Billing; normative credit order; verify state machine; amount mismatch → FAILED+metadata. **No `WALLET_HARDENING_V1`.** Rollback = revert.

### PR 2 — Channels + DTO min

- **Title:** `feat(billing): Paystack channels + fund minimum DTO`
- **Files:** `paystack.client.ts`, specs, `billing.controller.ts`, fund/checkout call sites
- **Dependencies:** PR1 (constant)
- **Description:** Default NGN channels; `@Min(1000)` on fund DTO.

### PR 3a — Frontend wallet/checkout callbacks **[early for E2E fund]**

- **Title:** `feat(web): billing wallet-callback + checkout callback PENDING poll`
- **Files:** `app/billing/wallet-callback/page.tsx`, `app/billing/callback/page.tsx`, `dashboard/billing/wallet/page.tsx`
- **Dependencies:** PR1–2
- **Description:** Verify + PENDING poll UX; align fund UI min. Does **not** rewrite deploy wizard.

### PR 3b — Deploy UX rewrite **[depends on create contract]**

- **Title:** `feat(web): deploy wizard — Pay from wallet vs Pay with Paystack (KD15)`
- **Files:** `dashboard/instances/new/page.tsx`
- **Dependencies:** **PR6** (`payWith`, `fund_required` / `checkout` / `provisioning`); PR3a for `/billing/callback`
- **Description / acceptance criteria:**
  - Stop fake progress → optimistic “is live” toast.
  - Before deploy, offer **Pay from wallet** (`payWith: 'wallet'`) and **Pay with Paystack** (`payWith: 'checkout'`).
  - Branch on `next.action`:
    - `provisioning` → poll instance / real progress.
    - `fund_required` → **no** `instanceId`; persist plan/SSH/hostname; deep-link wallet fund; after funding, **re-POST** with `payWith: 'wallet'`; user may switch to Paystack instead.
    - `checkout` → store `instanceId`; `POST /v1/billing/checkout`; open Paystack; `/billing/callback` polls instance (redirect ≠ success).
  - Never toast success before paid provisioning / RUNNING.
- **Note:** Split from callbacks so E2E funding (3a) is not blocked on create-path backend.

### PR 4 — Pending expiry (24h) + metadata

- **Title:** `feat(wallet): 24h PENDING funding expiry + verify metadata`
- **Files:** `wallet.service.ts`, cron/job wiring (`JOBS` + processor), Prisma additive migration (`updatedAt`, `(status, createdAt)` index)
- **Dependencies:** PR1
- **Description:** Expire `wallet_fund_*` PENDING older than **24h** → FAILED `reason: expired`; persist channel/paid kobo on success.

### PR 5 — Wallet-first renewals + invoices + env flag

- **Title:** `feat(subscriptions): idempotent wallet-first dailySweep + invoices + WALLET_FIRST_RENEWAL`
- **Files:** `subscriptions.service.ts`, `subscriptions.module.ts` (**import WalletModule**, not BillingModule), `env.ts` (`WALLET_FIRST_RENEWAL`), tests (duplicate sweep / crash idempotency)
- **Dependencies:** PR1 (`deductInTx`, WalletModule)
- **Description:** Normative idempotent wallet path (period Payment + debit refs in one TX); skip if already SUCCESS; card fallback unchanged structure + Invoice PAID; `addMonth`; grace when both fail.

### PR 6 — Instance create transactional integrity + KD15 dual paths

- **Title:** `fix(instances): payWith wallet|checkout, deductInTx, addMonth, fund_required`
- **Files:** `instances.service.ts`, create DTO / controller validation, optional unpaid-CREATING sweeper job
- **Dependencies:** PR1 (`deductInTx`)
- **Description:** Add `payWith?: 'wallet'|'checkout'` (default wallet). Wallet path: single TX debit+Payment+Subscription+Invoice; insufficient → rollback + `fund_required` (no `instanceId`). Checkout path: persist unpaid CREATING + `next.action='checkout'` + `instanceId` for existing billing checkout. Unblocks PR3b. Optional 24h sweeper for abandoned checkout CREATING.

### PR 7 — Admin ledger + Payment DTOs + UI truth **[launch]**

- **Title:** `feat(admin): wallet ledger read APIs, Payment list DTO, fix labels/balance, retry-verify`
- **Files:** `admin.controller.ts`, `billing.service.ts` (`listPayments` mapping), `payments/page.tsx`, `transactions/page.tsx`, `customers/[id]/page.tsx`
- **Dependencies:** PR1; PR4 helpful for metadata/channel
- **Description:** Map Payment list to UI fields; real wallet balance; retitle mislabeled “Wallet” Payment views; ledger list/detail for `WalletTransaction`; funding **retry-verify**. **Out of scope:** manual wallet adjust (see PR7b).

### PR 7b — Audited admin wallet adjust **[post-MVP, deferred, not launch-blocking]**

- **Title:** `feat(admin): audited wallet balance adjust`
- **Files:** `admin.controller.ts` (`POST …/customers/:id/wallet/adjust`), `wallet.service.ts` adjust helper, AuditLog wiring, admin UI confirm dialog
- **Dependencies:** PR7
- **Description:** ADMIN-only CREDIT/DEBIT with required reason; AuditLog; optional notify. Ships after launch when mismatch/refund runbooks are proven. **Do not** block MVP on this PR.

### PR 8 — Docs + Prometheus custom metrics

- **Title:** `docs(billing): wallet money-truth; feat: wallet Prometheus counters`
- **Files:** `ARCHITECTURE.md`, `SECURITY.md`, `FRONTEND_INTEGRATION.md`, providers using `makeCounterProvider`, `observability/prometheus/alerts.yml`
- **Dependencies:** PR1–6 for accurate behavior
- **Description:** Document ledger vs Payment, verify state machine, KD15 `payWith` wallet|checkout create contract, WalletModule, units, callbacks; wire counters into existing Prometheus module.

### Suggested merge order

```text
PR1 → PR2 → PR3a (callbacks / E2E fund)
 PR1 → PR4 (expiry)
 PR1 → PR5 (idempotent renewals)
 PR1 → PR6 (create KD15) → PR3b (deploy UX)
 PR1/PR4 → PR7 (admin read + retry-verify)
 PR1–6 → PR8 (docs/metrics)
 PR7 → PR7b (adjust, post-MVP, optional)
```
