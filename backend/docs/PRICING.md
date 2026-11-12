# Usage-Aware Pricing

NairaCloud plans stay provisioned units: each plan owns a vCPU, RAM and
storage cap. The base monthly price now also carries allowances for the two
things that grow with a real workload — **active users** and **traffic** —
plus unit rates for anything used above the plan.

This keeps the price predictable for a customer inside the plan and makes the
bill track the resources a growing app actually consumes.

## What a plan price includes

| Field | Meaning |
| --- | --- |
| `priceNgn` | Base monthly price |
| `cpu`, `ramMb`, `storageGb` | Hard compute caps, included in the base |
| `includedActiveUsers` | Monthly active users included in the base |
| `includedTrafficGb` | GB of network traffic included in the base |
| `perActiveUserNgn` | NGN per active user above the allowance, per month |
| `perTrafficGbNgn` | NGN per GB above the traffic allowance |
| `perExtraCpuNgn` | NGN per vCPU above the compute cap, per month |
| `perExtraRamGbNgn` | NGN per GB of RAM above the cap, per month |
| `perExtraStorageGbNgn` | NGN per GB of storage above the cap, per month |

**A zero rate disables that meter.** A plan with `perTrafficGbNgn = 0` is
unmetered for traffic; a plan with `perActiveUserNgn = 0` does not charge for
extra users. This is how plans that predate metering keep behaving exactly as
they did: base price only.

## Formula

```text
base       = priceNgn
users      = max(0, activeUsers      - includedActiveUsers)  × perActiveUserNgn
traffic    = max(0, trafficGb        - includedTrafficGb)    × perTrafficGbNgn
cpu        = max(0, requestedCpu     - planCpu)              × perExtraCpuNgn
ram        = max(0, requestedRamGb   - planRamGb)            × perExtraRamGbNgn
storage    = max(0, requestedStorage - planStorageGb)        × perExtraStorageGbNgn
total      = base + users + traffic + cpu + ram + storage
```

All amounts are in naira and rounded to kobo at the line level. The quote also
returns `effectivePerUserNgn = total / activeUsers`, which is the number to
watch when comparing plans.

### Worked example

Take a plan at ₦3,500 with 25 active users, 100 GB traffic, 1 vCPU, 1 GB RAM
and 20 GB storage included, plus these rates: ₦50/extra user, ₦20/extra GB,
₦1,000/extra vCPU, ₦500/extra GB RAM, ₦50/extra GB storage.

A workload with **30 users, 120 GB traffic, 1.5 vCPU, 1.5 GB RAM and 25 GB
storage** prices as:

| Line | Calculation | Amount |
| --- | --- | ---: |
| Base | — | ₦3,500 |
| Users | 5 × ₦50 | ₦250 |
| Traffic | 20 × ₦20 | ₦400 |
| vCPU | 0.5 × ₦1,000 | ₦500 |
| RAM | 0.5 × ₦500 | ₦250 |
| Storage | 5 × ₦50 | ₦250 |
| **Total** | | **₦5,150** |

The customer can see every line before choosing a plan, and the
`effectivePerUserNgn` is ₦171.67 for this workload.

## Recommendation

`GET /v1/pricing/quote` without `planId` evaluates every non-disabled plan and
recommends the cheapest one that:

1. has an allowance for the requested active users (or leaves users unmetered), and
2. has enough vCPU, RAM and storage to provision the workload.

If no plan fits, the cheapest metered quote is returned with
`fits.provisionable = false` and a warning. That is intentional: a calculator
should still give an answer for an unusually large workload, but the UI must
make clear that the customer needs a custom size.

Traffic is allowed to overflow without changing the recommendation — it is
metered, not a provisioning constraint.

## Requesting a quote

```http
GET /v1/pricing/quote?activeUsers=100&trafficGb=250&cpu=2&ramGb=2&storageGb=40
```

Pin a plan by id or slug:

```http
GET /v1/pricing/quote?planId=starter&activeUsers=100&trafficGb=250
```

The response contains:

- `plan` — the recommended or pinned plan,
- `requested` and `included` — the two sides of every allowance,
- `overage` — quantities above the allowances,
- `lines` — base plus each billable overage, with unit price and amount,
- `totalNgn`, `effectivePerUserNgn`,
- `fits` — per-dimension fit and an overall `provisionable` flag,
- `warnings` — plain-language explanations,
- `alternatives` — the next cheapest plans for the same workload.

## Setting rates

The admin **Plan Matrix** (`/admin/plans`) edits every field above. A simple
way to pick numbers:

1. Decide the user allowance for a plan from the load it can serve (for
   example, 25 users on the smallest paid plan).
2. Set `perActiveUserNgn` to the value of the extra compute and support that
   one user needs. Keep it above your marginal cost.
3. Set `includedTrafficGb` to a generous monthly allowance and
   `perTrafficGbNgn` above the host's egress cost plus margin.
4. Set compute overage rates above the next plan's effective rate per unit,
   so the calculator naturally recommends an upgrade instead of endless
   overage.

Keep overage prices transparent. A customer should be able to predict the next
invoice from the line items the quote returns.

## Pay as you go (opt-in, rates from `.env`)

Customers on a **paid** plan can enable PAYG per instance
(`POST /v1/instances/:id/pay-as-you-go` `{ enabled: true }`).

| Env | Meaning |
| --- | --- |
| `USAGE_RATE_CPU_NGN` | NGN per extra vCPU / month above the plan |
| `USAGE_RATE_RAM_GB_NGN` | NGN per extra GB RAM / month |
| `USAGE_RATE_EGRESS_GB_NGN` | NGN per GB egress above the allowance |
| `USAGE_INCLUDED_EGRESS_GB` | Included egress GB for PAYG |
| `USAGE_AUTOSCALE_*` | CPU/RAM thresholds, steps, and caps |

- **PAYG off** → renewal = plan base only.
- **PAYG on** → renewal = base + env rates × peak CPU/RAM/egress above the plan.
  Allocated headroom from autoscale does not bill by itself; peaks do.
- Autoscale runs with the metrics rollup: high average CPU/RAM raises
  `allocated*` and applies `docker update` on the node.

### Daily PAYG cost series (`GET /v1/usage/payg-cost-series`)

The usage chart shows a per-day NGN cost for the last 7–90 days. The monthly
plan base is prorated per day (`priceNgn / 30`) and charged only for days the
instance is alive — created at or before that day and not yet deleted. Days
before creation or after deletion show zero, so the chart never presents
misleading historical costs for instances that were created or deleted mid-month.

CPU/RAM overage for a day uses that day's measured peaks (`max(plan, peak)`).
Egress overage uses the **same formula as the renewal** —
`max(0, total traffic − prorated included allowance)` — allocated across the
alive days in proportion to each day's traffic, so the daily chart sums to
exactly what the monthly renewal would charge. A day with traffic but no usage
samples still bills the base (the instance existed), just with zero overage.

Public rates: `GET /v1/usage/payg-rates`. Estimate: `GET /v1/usage/billing-estimate`.

## Metered renewals (rank up from the base plan)

Typical path: stay on **STARTER (1 vCPU / 1 GB)** with PAYG enabled. Renewals
charge the usage-aware quote; compute ranks up when period peaks exceed the
plan includes.

1. **CPU / RAM / disk** — billable size is
   `max(plan, period peak from UsageMetric, instance.allocated*)`.
   Peak vCPU = `max(cpuPct)/100 × plan.cpu`. Extra units bill at
   `perExtraCpuNgn` / `perExtraRamGbNgn` / `perExtraStorageGbNgn`.
   Raise allocation without changing plan via
   `POST /v1/instances/:id/resources` `{ cpu, ramMb, storageGb }`.
2. **Traffic** — period GB from `UsageMetric.networkMb` (cumulative docker
   Net I/O; positive deltas over the window, including counter resets).
3. **Active users** — last value from
   `POST /v1/instances/:id/active-users` (dashboard or API key).
4. **Invoice** — `amountNgn = quote.totalNgn` with `lineItems` for base and
   each overage line. Wallet-first debit or Paystack `chargeAuthorization`.

Preview: `GET /v1/usage/billing-estimate`.

### Example (STARTER ₦3,500 · 1 vCPU / 1 GB / 20 GB)

Rates: ₦2,000/extra vCPU, ₦1,500/extra GB RAM, ₦50/extra GB disk.

Rank up to 2 vCPU + 2 GB RAM + 40 GB disk → overage 1 + 1 + 20 →
₦2,000 + ₦1,500 + ₦1,000 = **₦4,500** on top of the ₦3,500 base
(**₦8,000** total) without leaving STARTER.

## Scope

Still out of scope:

- automatic MAU collection inside the guest (apps must report),
- live docker resize when `allocated*` changes (billing records the rank-up;
  apply capacity on the node separately),
- a hard spend cap or mid-cycle suspend on unpaid overage (failed renewals
  still enter the existing grace → suspend path).
