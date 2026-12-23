# Current Sprint Status — Sprint 16 (Multi-Select Registration + Free-First Freemium & VIP Engine)

- **Status:** Complete & verified (`42/42` smoke checks, `11/11` adversarial/concurrency checks, Desktop + `390×844` Mobile EN/UR Chrome QA, `0` lint/build errors).
- **Registration UX (`src/app/register/page.tsx`, `POST /api/v1/auth/register`):**
  - Replaced detached `First Workspace Name` with `Account / Group Name`, min 8-char password, and multi-select workspace cards with inline space names, locked `BUSINESS`/`HOME` type badges, and non-blocking name-mismatch tips.
  - Atomically creates 1..N selected spaces in one Prisma transaction and redirects cleanly to `/spaces` when `>1` space is chosen (fixed `authStatus` redirect race via `postRegisterTargetRef`).
- **Free-First, Monetization-Ready Engine (`src/lib/billing.ts`, `src/lib/billing-helpers.ts`, `src/lib/plan-limits.ts`):**
  - Additive MySQL migration `20261223090000_sprint16_freemium_billing` adds `PlatformBillingConfig` (`FREE_LAUNCH` default), `PlanConfig`, `SubscriptionPayment`, and `Tenant` lifecycle + VIP/Comp fields.
  - `resolveEffectivePlan` unlocks all features in `FREE_LAUNCH` and for owner-granted `VIP_COMP` accounts; activates configurable limits & Pro feature gates (`multiItemInvoices`, `agreementsAndFleet`, `fullBackups`, `csvExport`) only in `FREEMIUM` mode.
- **Admin & Owner Billing UI:**
  - `/admin`: Direct Account Creator (`POST /api/v1/admin/tenants` + copyable credentials), 1-tap `VIP FREE` overrides, Subscription KPI strip, and `Billing & Plans` tab (master mode toggle, live PKR plan editor, receiving accounts, and `FOR UPDATE`-locked Payment Proof Queue).
  - `/settings` (`PRIMARY_OWNER` only): calm `Early Access` card in `FREE_LAUNCH`, `VIP Free` badge for Comp accounts, and full Plan/Upgrade/Proof/Receipt flow + slim expiry banner & tasteful `Pro` pills only when gated in `FREEMIUM`.
