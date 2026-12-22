# Current Sprint — HisaabFlow

- **Active Phase:** Sprint 12 Complete — Family-Rollout Polish Pack + Full `prompt.txt` Acceptance Audit
- **Live Site:** `https://hisab.creamcloud.org` (MySQL via Prisma 7.10.1 + Hostinger Node.js SSR)
- **Sprint 12 Deliverables:**
  - **Custodian Pending Cash Handoff & Supplier Payouts:** Added `GET /api/v1/workspaces/[id]/custodian-targets` (strictly names/IDs, zero balances) and `POST /api/v1/workspaces/[id]/custodian-requests` (`PENDING` double-entry transfer/settlement for 1-tap owner approval) + `CustodianRequestDialog` on Dashboard Custodian Focus banner (EN + UR).
  - **Urdu Smart Nudges & Localized Dates:** Localized all 6 server Smart Nudge categories (`src/lib/nudges.ts`, `/nudges`, `/summary?locale=`) and `formatShortDate(..., locale)` into natural Pakistani Urdu.
  - **Audit Fixes & Docs:** Loopback MySQL 9.1 `allowPublicKeyRetrieval` fix (`src/lib/db.ts`, `scripts/start-local-mysql.ps1`), Quick Add `Back to shortcuts` draft reset, Business budget empty-state copy (`budget.emptyBusiness`), `docs/MULTI_INDUSTRY_PLAYBOOK.md`, and refreshed `docs/AGENT_CONTEXT.md`.
  - **Android & Deploy Safeguards:** Built verified `app-debug.apk` (4.67 MB) synced to `https://hisab.creamcloud.org`, plus documented `git archive` / `-LiteralPath` Hostinger staging safeguard in `docs/DEPLOYMENT_AND_ANDROID.md`.
