# Customer Dashboard Redesign — improve-ui Audit + Plan

## Design language

- **Audited surface:** Customer dashboard (`/dashboard/*` in `apps/web`) — Overview, Instances list, Instance Detail, Deploy wizard, Usage, API Keys, SSH Keys, Billing (subscriptions/invoices/payment-methods/wallet), Support, Settings, Referrals.
- **Design sources:** `SOURCE_OF_TRUTH.md` (§3 Brand — locked, §4 UI consistency), `FRONTEND_PLAN.md` (§4 Customer Dashboard), `packages/config/tokens.css` (tokens + `.dashboard` flat palette), `apps/web/app/globals.css` (fonts, elevation, motion).
- **Documented decisions:** Dark-first flat palette (tone + hairlines, no shadows in `.dashboard`); one accent `#4ec9b0` (sparingly); white/black primary CTAs; IBM Plex Sans + IBM Plex Mono; radius 6/8/12/16; motion 150–200ms ease; ₦ mono for prices; tables → stacked cards <768px; sidebar → bottom sheet on mobile.
- **Governing owners and consumers:** `packages/config/tokens.css` (tokens), `packages/ui/src` (primitives + custom components), `apps/web/components/dashboard-shell.tsx` (shell), `apps/web/components/dashboard/*` (shared dashboard components), all `/dashboard/*` pages.
- **Explicit exceptions:** None documented.

## Findings

| # | Problem | Evidence | Proposed change | Scope | Confidence |
| --- | --- | --- | --- | --- | --- |
| 1 | Deploy wizard step cards use `rounded-2xl` (16px) | `tokens.css` `--radius-lg: 12px`, `--radius-mobile-nav: 16px`; SOURCE_OF_TRUTH §3 "Radius 6 controls, 8 cards/nav, 12 main containers, 16 floating mobile nav" | Use `rounded-lg` (12px) for step containers; reserve 16px for mobile nav | `instances/new/page.tsx` | High |
| 2 | Overview stat cards use arbitrary `text-[22px]`/`text-[13px]` sizes with `tracking-tight` on body text | SOURCE_OF_TRUTH §3 hierarchy; no binding contract on font sizes | Standardize: `text-sm` body, `text-base` labels, `text-2xl` display values, `tabular-nums` for data | `dashboard/page.tsx` | Medium |
| 3 | Instance detail header action buttons (Start/Stop/Restart) use `SecondaryButton` with no visual hierarchy distinction between safe/destructive | SOURCE_OF_TRUTH §3 "Primary CTAs are white/black; secondary are dark bordered surfaces"; §2.6 destructive = dialog confirm | Make Restart/Stop use secondary (bordered), Delete danger-tinted; keep one primary action | `instances/[id]/page.tsx` | Medium |

## Improve first

Finding #1 (radius drift on deploy wizard) — highest confidence, clear contract, trivial correction. The redesign below subsumes it.

## Redesign plan (user-requested full redesign, within locked brand)

### Goals
- **Scannability:** consistent type scale, tabular-nums for data, clear hierarchy.
- **Efficiency:** faster access to common actions, better use of space, clearer status.
- **Coherence:** one visual language across all dashboard pages.

### Principles (from brand contract)
- Flat palette: depth from tone + hairlines only (`.dashboard` scope).
- One accent `#4ec9b0` — charts, rings, live status, selected tabs, small highlights.
- White/black primary CTAs; dark bordered secondary.
- Radius: 6 controls, 8 cards, 12 containers, 16 mobile nav.
- Motion: 150–200ms ease; transform/opacity only.
- ₦ + mono for prices, IPs, hostnames, specs.

### Phase 1 — Shared components + shell
- `DashCard`: consistent `p-4`/`p-5`, `rounded-md`, hairline border, optional `elev-panel`/`elev-raised` tone.
- `PageHeader`: `text-lg`/`text-xl` heading, `font-medium`, `tracking-tight`; subtitle `text-sm text-text-muted`.
- `dashboard-shell`: refined sidebar (grouping, active pill, collapse), topbar (search trigger, notifications, account menu), mobile bottom nav.

### Phase 2 — Overview + Instances list
- Overview: stat cards (icon + label + value + sublabel), resource gauges row, recent instances compact list, wallet card, deploy CTA.
- Instances: filter bar (search + status + sort), bulk actions, 3-col card grid with status dot + specs.

### Phase 3 — Instance Detail + Deploy wizard
- Instance detail: refined header (hostname, status, plan badge, IP copy, actions), tabs, tab content.
- Deploy wizard: refined stepper (plan/OS/SSH/hostname/review), proper radius, clear progress.

### Phase 4 — Supporting pages
- Billing, Usage, Support, Settings, API Keys, SSH Keys, Referrals: refined tables/cards, consistent empty states, mobile stacked cards.

### Verification
- `npx tsc --noEmit` passes (strict, `exactOptionalPropertyTypes`).
- `npm run lint` passes.
- Manual path: overview → instances → detail → deploy → billing → settings.
